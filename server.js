require('dotenv').config();
const express = require('express');
const cors = require('cors');
const axios = require('axios');

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static(__dirname));

const MISTRAL_API_URL = 'https://api.mistral.ai/v1/chat/completions';
const API_KEY = process.env.MISTRAL_API_KEY;

console.log('\n═══════════════════════════════════════');
console.log('🔑 Clé API:', API_KEY ? `✅ ${API_KEY.substring(0, 10)}...` : '❌ AUCUNE');
console.log('🤖 Système multi-agents activé');
console.log('═══════════════════════════════════════\n');

if (!API_KEY) {
    console.error('❌ Clé API manquante !');
    process.exit(1);
}

// Helper : appel Mistral classique (non-streaming)
async function callMistral(systemPrompt, userPrompt, model = 'mistral-small-latest') {
    const response = await axios.post(MISTRAL_API_URL, {
        model: model,
        messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
        ],
        temperature: 0.3, // Plus bas pour l'audit (plus précis)
        max_tokens: 2048
    }, {
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${API_KEY}`
        },
        timeout: 60000
    });
    return response.data.choices[0].message.content;
}

// Helper : appel Mistral avec streaming
async function streamMistral(systemPrompt, userPrompt, onChunk, model = 'mistral-small-latest') {
    const response = await axios.post(MISTRAL_API_URL, {
        model: model,
        messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
        ],
        temperature: 0.7,
        max_tokens: 8192,
        stream: true
    }, {
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${API_KEY}`
        },
        responseType: 'stream',
        timeout: 180000
    });

    let fullText = '';
    let buffer = '';

    return new Promise((resolve, reject) => {
        response.data.on('data', (chunk) => {
            buffer += chunk.toString();
            const lines = buffer.split('\n');
            buffer = lines.pop();

            for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed || !trimmed.startsWith('data:')) continue;
                const data = trimmed.slice(5).trim();
                if (data === '[DONE]') {
                    resolve(fullText);
                    return;
                }
                try {
                    const parsed = JSON.parse(data);
                    const content = parsed.choices?.[0]?.delta?.content || '';
                    if (content) {
                        fullText += content;
                        onChunk(content, fullText.length);
                    }
                } catch (e) {}
            }
        });

        response.data.on('end', () => resolve(fullText));
        response.data.on('error', reject);
    });
}

// ============================================================
//  ROUTE PRINCIPALE : 3 AGENTS
// ============================================================
app.post('/api/generate-site', async (req, res) => {
    const { prompt, style, cahierDesCharges } = req.body;

    console.log('\n📥 Nouvelle requête :');
    console.log('   Prompt:', prompt?.substring(0, 50) + '...');
    console.log('   Style:', style);

    if (!prompt || !style) {
        return res.status(400).json({ error: 'Prompt et style requis' });
    }

    // Configuration SSE
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const sendEvent = (type, data) => {
        res.write(`data: ${JSON.stringify({ type, ...data })}\n\n`);
    };

    try {
        // ══════════════════════════════════════════════
        // 🤖 AGENT 1 : L'ARCHITECTE (Génération avec streaming)
        // ═══════════════════════════════════════════════
        console.log('\n🤖 Agent 1 (Architecte) : Génération initiale...');
        sendEvent('status', { message: ' Agent 1 : Génération du site...' });

        const systemGen = `Tu es un développeur web senior expert en JavaScript interactif. Tu génères UNIQUEMENT un fichier HTML autonome (HTML + CSS + JS).

RÈGLES STRICTES :
1. Retourne UNIQUEMENT le code HTML brut. Aucune explication, aucun markdown, pas de \`\`\`html.
2. Tout le CSS dans <style>, tout le JS dans <script> avant </body>.
3. Utilise Google Fonts (Inter, Poppins).

🔴 BOUTONS FONCTIONNELS OBLIGATOIRES :
- CHAQUE bouton doit avoir onclick="fonctionJS()" avec la fonction DÉFINIE dans le <script>
- Menu hamburger : toggleMenu() qui ajoute/retire la classe 'active' au menu
- Formulaire : handleSubmit(event) avec preventDefault(), validation email, et message de succès
- Smooth scroll : scrollToSection(id) avec scrollIntoView({behavior:'smooth'})
- Dark mode : toggleDarkMode() qui bascule data-theme sur <html>
- Modal : openModal() / closeModal() qui affichent/masquent une div
- TOUS les liens <a href="#section"> doivent scroller vers la section

IMAGES :
- Utilise https://images.unsplash.com/photo-...?w=800&h=600&fit=crop
- Ajoute toujours alt="..."

FONCTIONNALITÉS :
- Menu hamburger mobile fonctionnel
- Formulaire avec validation JS
- Animations au scroll (IntersectionObserver)
- Toggle dark mode
- Hover effects
- Footer avec liens

Style imposé : ${style}. Site 100% responsive. TOUS les boutons doivent être 100% fonctionnels.`;

        let userGen = `Crée un site web complet et INTERACTIF : "${prompt}"
Style : ${style}.
Retourne SEULEMENT le code HTML brut, sans markdown.`;

        if (cahierDesCharges) {
            userGen += `\n\nCAHIER DES CHARGES (à respecter IMPÉRATIVEMENT) :\n${cahierDesCharges}`;
        }

        // Streaming de l'Agent 1
        let generatedCode = await streamMistral(
            systemGen, 
            userGen, 
            (chunk, total) => {
                sendEvent('chunk', { content: chunk, total });
            },
            'mistral-small-latest' // Rapide pour le streaming
        );

        console.log(`✅ Agent 1 terminé. ${generatedCode.length} caractères.`);

        // ═══════════════════════════════════════════════
        // 🕵️ AGENT 2 : L'AUDITEUR (Analyse du code)
        // ═══════════════════════════════════════════════
        console.log('\n🕵️ Agent 2 (Auditeur) : Analyse du code...');
        sendEvent('status', { message: '🕵️ Agent 2 : Audit du code en cours...' });

        const systemAudit = `Tu es un expert QA en développement web. Analyse le code HTML fourni et cherche UNIQUEMENT ces erreurs critiques :

1. Boutons avec onclick="fonction()" mais la fonction n'est PAS définie dans le <script>
2. Formulaire sans preventDefault() ou sans validation
3. Menu hamburger sans fonction toggleMenu() définie
4. Liens <a href="#..."> sans smooth scroll
5. Balises HTML non fermées (html, body, div, section)

Réponds UNIQUEMENT par un JSON valide (pas de markdown) :
{"errors": ["liste des erreurs trouvées"], "needsCorrection": true ou false}

Si tout est bon : {"errors": [], "needsCorrection": false}`;

        const auditResponse = await callMistral(
            systemAudit, 
            `Voici le code à auditer :\n\n${generatedCode.substring(0, 15000)}`, // Limite pour éviter le dépassement
            'mistral-small-latest'
        );

        console.log('📋 Réponse audit:', auditResponse.substring(0, 200));

        // Parser le JSON de l'audit
        let auditData;
        try {
            const jsonMatch = auditResponse.match(/\{[\s\S]*\}/);
            auditData = jsonMatch ? JSON.parse(jsonMatch[0]) : { errors: [], needsCorrection: false };
        } catch (e) {
            console.warn('⚠️ JSON audit invalide, on suppose OK');
            auditData = { errors: [], needsCorrection: false };
        }

        sendEvent('audit', { 
            errors: auditData.errors, 
            needsCorrection: auditData.needsCorrection 
        });

        // ═══════════════════════════════════════════════
        // 🔧 AGENT 3 : LE CORRECTEUR (Si erreurs détectées)
        // ═══════════════════════════════════════════════
        if (auditData.needsCorrection && auditData.errors.length > 0) {
            console.log(`\n🔧 Agent 3 (Correcteur) : Correction de ${auditData.errors.length} erreur(s)...`);
            sendEvent('status', { message: `🔧 Agent 3 : Correction de ${auditData.errors.length} erreur(s)...` });

            const systemFix = `Tu es un développeur senior. Tu dois corriger le code HTML suivant en résolvant CES erreurs spécifiques :

${auditData.errors.map((e, i) => `${i + 1}. ${e}`).join('\n')}

RÈGLES :
- Retourne le code HTML COMPLET et CORRIGÉ (pas juste les parties modifiées)
- Aucune explication, aucun markdown
- Garde tout le reste du code intact
- Assure-toi que TOUTES les fonctions onclick sont bien définies dans le <script>`;

            const userFix = `Code original à corriger :\n\n${generatedCode}`;

            // Streaming de la correction
            generatedCode = await streamMistral(
                systemFix,
                userFix,
                (chunk, total) => {
                    sendEvent('chunk-fix', { content: chunk, total });
                },
                'mistral-small-latest'
            );

            console.log(`✅ Agent 3 terminé. Code corrigé : ${generatedCode.length} caractères.`);
        } else {
            console.log('✅ Aucune erreur critique détectée. Code validé !');
        }

        // ══════════════════════════════════════════════
        // 📤 ENVOI FINAL
        // ═══════════════════════════════════════════════
        // Nettoyage final
        generatedCode = generatedCode
            .replace(/^```(?:html|js|css)?\s*/i, '')
            .replace(/```\s*$/i, '')
            .trim();

        sendEvent('done', { 
            code: generatedCode, 
            audit: auditData,
            agentsUsed: auditData.needsCorrection ? 3 : 2
        });

        console.log('\n✅ Génération complète terminée !');
        res.end();

    } catch (error) {
        console.error('\n❌ ERREUR :', error.message);
        let msg = 'Erreur interne';
        if (error.response?.status === 401) msg = 'Clé API invalide';
        if (error.response?.status === 429) msg = 'Limite de requêtes atteinte';
        if (error.code === 'ECONNABORTED') msg = 'Timeout : Mistral trop lent';
        
        sendEvent('error', { message: msg });
        res.end();
    }
});

const PORT = 3000;
app.listen(PORT, () => {
    console.log(`\n✅ Serveur lancé sur http://localhost:${PORT}`);
    console.log(`🌊 Streaming + 3 Agents activés\n`);
});