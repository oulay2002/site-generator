// ============================================================
//  Générateur Mistral AI — Version Complète avec Éditeur
// ============================================================

let selectedStyle = 'Minimaliste moderne';
let generatedCode = '';
let keyVisible = false;
let isGenerating = false;
let cahierChargeContent = '';
let cahierChargeFileName = '';
let uploadedImages = []; // Stocke les images uploadées (base64)
let isVisualEditMode = false;

// --- Initialisation ---
document.addEventListener('DOMContentLoaded', () => {
    const savedKey = localStorage.getItem('mistral_api_key');
    if (savedKey) document.getElementById('apiKey').value = savedKey;
    
    // Compteur de caractères
    const prompt = document.getElementById('prompt');
    prompt.addEventListener('input', updateCharCount);
    
    // Raccourci Ctrl+Enter
    prompt.addEventListener('keydown', (e) => {
        if (e.ctrlKey && e.key === 'Enter') {
            e.preventDefault();
            generate();
        }
    });
    
    updateCharCount();
});

// --- Compteur de caractères ---
function updateCharCount() {
    const prompt = document.getElementById('prompt');
    document.getElementById('charCount').textContent = prompt.value.length;
}

// --- Thème Clair/Sombre ---
function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('theme', next);
    updateThemeIcon(next);
}

function updateThemeIcon(theme) {
    const icon = document.getElementById('themeIcon');
    icon.className = theme === 'dark' ? 'ti ti-sun' : 'ti ti-moon';
}

// --- Clé API ---
function toggleKey() {
    const inp = document.getElementById('apiKey');
    const icon = document.getElementById('eyeIcon');
    keyVisible = !keyVisible;
    inp.type = keyVisible ? 'text' : 'password';
    icon.className = keyVisible ? 'ti ti-eye-off' : 'ti ti-eye';
}

// --- Chips ---
function addChip(el, text) {
    const prompt = document.getElementById('prompt');
    const current = prompt.value.trim();
    prompt.value = current ? `${current} ${text}` : text;
    el.classList.toggle('active');
    updateCharCount();
    prompt.focus();
}

// --- Style ---
function selectStyle(el, style) {
    document.querySelectorAll('.opt-card').forEach(c => c.classList.remove('active'));
    el.classList.add('active');
    selectedStyle = style;
}

// --- Onglets ---
function showTab(tab) {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.getElementById(`tab-${tab}`).classList.add('active');
    document.getElementById('previewTab').style.display = tab === 'preview' ? 'block' : 'none';
    document.getElementById('codeTab').style.display = tab === 'code' ? 'block' : 'none';
    document.getElementById('editorTab').style.display = tab === 'editor' ? 'block' : 'none';
    document.getElementById('imagesTab').style.display = tab === 'images' ? 'block' : 'none';
}

// --- Copier ---
function copyCode() {
    if (!generatedCode) {
        showToast('Aucun code à copier', 'error');
        return;
    }
    navigator.clipboard.writeText(generatedCode).then(() => {
        showToast('Code copié !', 'success');
    }).catch(() => {
        showToast('Impossible de copier', 'error');
    });
}

// --- Télécharger HTML ---
function downloadCode() {
    if (!generatedCode) {
        showToast('Aucun code à télécharger', 'error');
        return;
    }
    const blob = new Blob([generatedCode], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'site-genere.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Fichier téléchargé !', 'success');
}

// --- Export ZIP avec images ---
async function downloadZipWithImages() {
    if (!generatedCode) {
        showToast('Aucun code à exporter', 'error');
        return;
    }
    
    try {
        const zip = new JSZip();
        const imgFolder = zip.folder("images");
        
        // Ajouter le HTML
        let finalCode = generatedCode;
        
        // Si des images sont uploadées, les ajouter au ZIP et modifier les URLs
        if (uploadedImages.length > 0) {
            uploadedImages.forEach((img, index) => {
                const fileName = img.name || `image-${index}.png`;
                const base64Data = img.data.split(',')[1]; // Enlever le prefix data:image/...
                imgFolder.file(fileName, base64Data, { base64: true });
                
                // Remplacer l'URL dans le HTML
                const regex = new RegExp(img.originalUrl || `image-${index}`, 'g');
                finalCode = finalCode.replace(regex, `images/${fileName}`);
            });
        }
        
        zip.file("index.html", finalCode);
        
        // Ajouter un README
        imgFolder.file("README.txt", 
`IMAGES UPLOADÉES
================
Ces images ont été ajoutées automatiquement par le générateur.
Pour les utiliser dans votre site, référencez-les comme suit :
<img src="images/nom-de-l-image.jpg" alt="...">
`);
        
        const content = await zip.generateAsync({ type: "blob" });
        const url = URL.createObjectURL(content);
        const a = document.createElement('a');
        a.href = url;
        a.download = "site-genere-complet.zip";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast('ZIP téléchargé avec les images !', 'success');
    } catch (e) {
        showToast("Erreur ZIP: " + e.message, 'error');
    }
}

// --- Régénérer ---
function regenerate() {
    if (lastPrompt) {
        generate();
    } else {
        showToast('Aucune génération précédente', 'error');
    }
}

// --- Toast ---
function showToast(msg, type = 'success') {
    const toast = document.getElementById('toast');
    if (!toast) { alert(msg); return; }
    toast.textContent = msg;
    toast.className = `toast show ${type}`;
    setTimeout(() => toast.classList.remove('show'), 3000);
}

// --- Erreur ---
function showError(msg) {
    const el = document.getElementById('errorMsg');
    if (el) {
        el.textContent = msg;
        el.classList.add('visible');
        setTimeout(() => el.classList.remove('visible'), 6000);
    }
}

// ============================================================
//  ÉTAPE 2 : RECHERCHE / REMPLACEMENT
// ============================================================

function replaceText() {
    const searchInput = document.getElementById('searchInput');
    const replaceInput = document.getElementById('replaceInput');
    const codeOutput = document.getElementById('codeOutput');
    
    const searchText = searchInput.value;
    const replaceText = replaceInput.value;
    
    if (!searchText) {
        showToast('Veuillez entrer un texte à rechercher', 'error');
        return;
    }
    
    const code = codeOutput.value;
    const regex = new RegExp(escapeRegExp(searchText), 'g');
    
    if (regex.test(code)) {
        const newCode = code.replace(regex, replaceText);
        codeOutput.value = newCode;
        generatedCode = newCode;
        
        // Mettre à jour l'aperçu si visible
        const frame = document.getElementById('previewFrame');
        if (frame.srcdoc) {
            frame.srcdoc = newCode;
        }
        
        showToast('Texte remplacé !', 'success');
    } else {
        showToast('Texte non trouvé', 'error');
    }
}

function replaceAll() {
    replaceText();
}

function escapeRegExp(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ============================================================
//  ÉTAPE 1 : ÉDITEUR VISUEL
// ============================================================

function enableVisualEdit() {
    if (!generatedCode) {
        showToast('Générez d\'abord un site', 'error');
        return;
    }
    
    isVisualEditMode = true;
    document.getElementById('editStatus').classList.add('visible');
    document.getElementById('editStatus').textContent = 'Mode édition activé - Cliquez sur un élément';
    
    // Rendre les éléments de l'iframe éditables
    const frame = document.getElementById('previewFrame');
    const frameDoc = frame.contentDocument || frame.contentWindow.document;
    
    // Ajouter des écouteurs d'événements sur tous les éléments interactifs
    const elements = frameDoc.querySelectorAll('h1, h2, h3, h4, p, span, a, img, button');
    
    elements.forEach(el => {
        el.classList.add('editable-element');
        el.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            handleElementClick(el);
        });
    });
    
    showToast('Mode édition activé - Cliquez sur un élément', 'success');
}

function handleElementClick(element) {
    const tagName = element.tagName.toLowerCase();
    
    if (tagName === 'img') {
        editImage(element);
    } else if (tagName === 'a') {
        editLink(element);
    } else {
        editText(element);
    }
}

function editText(element) {
    const currentText = element.textContent;
    const newText = prompt('Nouveau texte :', currentText);
    
    if (newText !== null && newText.trim() !== '') {
        element.textContent = newText;
        updateCodeFromPreview();
        showToast('Texte modifié !', 'success');
    }
}

function editImage(element) {
    const currentSrc = element.src;
    const newSrc = prompt('Nouvelle URL d\'image :', currentSrc);
    
    if (newSrc !== null && newSrc.trim() !== '') {
        element.src = newSrc;
        updateCodeFromPreview();
        showToast('Image modifiée !', 'success');
    }
}

function editLink(element) {
    const currentHref = element.href;
    const newHref = prompt('Nouvelle URL du lien :', currentHref);
    
    if (newHref !== null && newHref.trim() !== '') {
        element.href = newHref;
        updateCodeFromPreview();
        showToast('Lien modifié !', 'success');
    }
}

function updateCodeFromPreview() {
    const frame = document.getElementById('previewFrame');
    const frameDoc = frame.contentDocument || frame.contentWindow.document;
    generatedCode = '<!DOCTYPE html>\n' + frameDoc.documentElement.outerHTML;
    document.getElementById('codeOutput').value = generatedCode;
}

function disableVisualEdit() {
    isVisualEditMode = false;
    document.getElementById('editStatus').classList.remove('visible');
    
    // Retirer les classes editable
    const frame = document.getElementById('previewFrame');
    const frameDoc = frame.contentDocument || frame.contentWindow.document;
    const elements = frameDoc.querySelectorAll('.editable-element');
    elements.forEach(el => {
        el.classList.remove('editable-element');
        el.onclick = null;
    });
    
    showToast('Mode édition désactivé', 'success');
}

function editGlobalText() {
    if (!generatedCode) {
        showToast('Générez d\'abord un site', 'error');
        return;
    }
    
    showModal('Modifier un texte global', 'text');
}

function editGlobalColors() {
    if (!generatedCode) {
        showToast('Générez d\'abord un site', 'error');
        return;
    }
    
    showModal('Modifier les couleurs', 'colors');
}

function showModal(title, type) {
    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    
    let content = '';
    if (type === 'text') {
        content = `
            <div class="modal">
                <h3>${title}</h3>
                <textarea id="modalSearch" placeholder="Texte à rechercher..."></textarea>
                <textarea id="modalReplace" placeholder="Nouveau texte..."></textarea>
                <div class="modal-actions">
                    <button class="btn-cancel" onclick="closeModal()">Annuler</button>
                    <button class="btn-save" onclick="applyGlobalTextReplace()">Appliquer</button>
                </div>
            </div>
        `;
    } else if (type === 'colors') {
        content = `
            <div class="modal">
                <h3>${title}</h3>
                <p>Entrez les codes couleur (hex ou nom) :</p>
                <input type="text" id="colorPrimary" placeholder="Couleur principale (ex: #6366f1)">
                <input type="text" id="colorSecondary" placeholder="Couleur secondaire">
                <input type="text" id="colorBackground" placeholder="Couleur de fond">
                <div class="modal-actions">
                    <button class="btn-cancel" onclick="closeModal()">Annuler</button>
                    <button class="btn-save" onclick="applyGlobalColors()">Appliquer</button>
                </div>
            </div>
        `;
    }
    
    modal.innerHTML = content;
    document.body.appendChild(modal);
}

function closeModal() {
    const modal = document.querySelector('.modal-overlay');
    if (modal) {
        modal.remove();
    }
}

function applyGlobalTextReplace() {
    const searchText = document.getElementById('modalSearch').value;
    const replaceText = document.getElementById('modalReplace').value;
    
    if (!searchText) {
        showToast('Veuillez entrer un texte à rechercher', 'error');
        return;
    }
    
    const regex = new RegExp(escapeRegExp(searchText), 'g');
    generatedCode = generatedCode.replace(regex, replaceText);
    document.getElementById('codeOutput').value = generatedCode;
    document.getElementById('previewFrame').srcdoc = generatedCode;
    
    closeModal();
    showToast('Modifications appliquées !', 'success');
}

function applyGlobalColors() {
    const primary = document.getElementById('colorPrimary').value;
    const secondary = document.getElementById('colorSecondary').value;
    const background = document.getElementById('colorBackground').value;
    
    let code = generatedCode;
    
    if (primary) {
        code = code.replace(/#[0-9a-fA-F]{6}/g, (match, index) => {
            return index === 0 ? primary : match;
        });
    }
    
    generatedCode = code;
    document.getElementById('codeOutput').value = code;
    document.getElementById('previewFrame').srcdoc = code;
    
    closeModal();
    showToast('Couleurs modifiées !', 'success');
}

// ============================================================
//  ÉTAPE 3 : GESTIONNAIRE D'IMAGES
// ============================================================

function handleImageUpload(event) {
    const files = event.target.files;
    
    if (files.length === 0) return;
    
    Array.from(files).forEach(file => {
        if (!file.type.startsWith('image/')) return;
        
        const reader = new FileReader();
        reader.onload = (e) => {
            const imageData = {
                name: file.name,
                data: e.target.result, // base64
                originalUrl: null
            };
            uploadedImages.push(imageData);
            displayUploadedImages();
        };
        reader.readAsDataURL(file);
    });
    
    showToast(`${files.length} image(s) uploadée(s)`, 'success');
}

function displayUploadedImages() {
    const container = document.getElementById('uploadedImages');
    
    if (uploadedImages.length === 0) {
        container.innerHTML = '<p class="empty-state">Aucune image uploadée.</p>';
        return;
    }
    
    container.innerHTML = uploadedImages.map((img, index) => `
        <div class="image-item">
            <img src="${img.data}" alt="${img.name}">
            <div class="image-item-info">${img.name}</div>
            <div class="image-item-actions">
                <button onclick="copyImageUrl(${index})" title="Copier l'URL">
                    <i class="ti ti-copy"></i>
                </button>
                <button onclick="removeImage(${index})" title="Supprimer">
                    <i class="ti ti-trash"></i>
                </button>
            </div>
        </div>
    `).join('');
}

function copyImageUrl(index) {
    const img = uploadedImages[index];
    navigator.clipboard.writeText(img.data).then(() => {
        showToast('URL copiée !', 'success');
    });
}

function removeImage(index) {
    uploadedImages.splice(index, 1);
    displayUploadedImages();
    showToast('Image supprimée', 'success');
}

function autoReplaceImages() {
    if (uploadedImages.length === 0) {
        showToast('Uploadez d\'abord des images', 'error');
        return;
    }
    
    if (!generatedCode) {
        showToast('Générez d\'abord un site', 'error');
        return;
    }
    
    let code = generatedCode;
    let replaced = 0;
    
    // Trouver toutes les images Unsplash
    const unsplashRegex = /https:\/\/images\.unsplash\.com\/[^\s"']+/g;
    const matches = code.match(unsplashRegex) || [];
    
    // Remplacer par les images uploadées
    matches.forEach((url, index) => {
        if (uploadedImages[index]) {
            code = code.replace(url, uploadedImages[index].data);
            uploadedImages[index].originalUrl = url;
            replaced++;
        }
    });
    
    if (replaced > 0) {
        generatedCode = code;
        document.getElementById('codeOutput').value = code;
        document.getElementById('previewFrame').srcdoc = code;
        showToast(`${replaced} image(s) remplacée(s)`, 'success');
    } else {
        showToast('Aucune image Unsplash trouvée', 'error');
    }
}

// ============================================================
//  CAHIER DES CHARGES
// ============================================================

async function handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    if (file.size > 5 * 1024 * 1024) {
        showError('Fichier trop lourd (max 5MB)');
        return;
    }
    
    try {
        let content = '';
        const ext = file.name.split('.').pop().toLowerCase();
        
        if (ext === 'pdf' && typeof pdfjsLib !== 'undefined') {
            const arrayBuffer = await file.arrayBuffer();
            const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
            for (let i = 1; i <= pdf.numPages; i++) {
                const page = await pdf.getPage(i);
                const textContent = await page.getTextContent();
                content += textContent.items.map(item => item.str).join(' ') + '\n';
            }
        } else {
            content = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = (e) => resolve(e.target.result);
                reader.onerror = (e) => reject(e);
                reader.readAsText(file);
            });
        }
        
        cahierChargeContent = content.trim();
        cahierChargeFileName = file.name;
        displayCahierPreview(file.name, content);
        showToast('Cahier des charges chargé !', 'success');
        
    } catch (e) {
        showError('Erreur lecture fichier: ' + e.message);
    }
}

function displayCahierPreview(fileName, content) {
    const preview = document.getElementById('cahierPreview');
    const nameEl = document.getElementById('fileName');
    const contentEl = document.getElementById('cahierContent');
    const fileInfo = document.querySelector('.file-upload-info');
    
    const previewContent = content.length > 500 
        ? content.substring(0, 500) + '...' 
        : content;
    
    nameEl.textContent = fileName;
    contentEl.textContent = previewContent;
    preview.style.display = 'block';
    fileInfo.innerHTML = '<i class="ti ti-check"></i> Fichier chargé';
    fileInfo.style.color = 'var(--success)';
}

function removeCahierCharge() {
    cahierChargeContent = '';
    cahierChargeFileName = '';
    const preview = document.getElementById('cahierPreview');
    const fileInfo = document.querySelector('.file-upload-info');
    const fileInput = document.getElementById('cahierCharge');
    
    preview.style.display = 'none';
    fileInput.value = '';
    fileInfo.innerHTML = '<i class="ti ti-upload"></i> Glissez-déposez ou cliquez pour uploader';
    fileInfo.style.color = 'var(--text-muted)';
}

// ============================================================
//  GÉNÉRATION PRINCIPALE
// ============================================================

let lastPrompt = '';

async function generate() {
    if (isGenerating) return;
    
    const apiKey = document.getElementById('apiKey').value.trim();
    const prompt = document.getElementById('prompt').value.trim();
    const errEl = document.getElementById('errorMsg');
    const statusEl = document.getElementById('statusBar');
    const btn = document.getElementById('genBtn');
    
    errEl.classList.remove('visible');
    
    if (!apiKey) {
        showError('Veuillez entrer votre clé API Mistral.');
        return;
    }
    if (!prompt) {
        showError('Veuillez décrire votre site.');
        return;
    }
    
    localStorage.setItem('mistral_api_key', apiKey);
    isGenerating = true;
    lastPrompt = prompt;
    
    btn.disabled = true;
    btn.innerHTML = '<i class="ti ti-loader-2 ti-spin"></i> Génération...';
    statusEl.classList.add('visible');
    document.getElementById('statusText').textContent = 'Mistral crée votre site...';
    document.getElementById('outputSection').classList.remove('visible');
    
    let userPrompt = `Crée un site web complet et INTERACTIF : "${prompt}"
Style : ${selectedStyle}.
Retourne SEULEMENT le code HTML brut.`;

    if (cahierChargeContent) {
        userPrompt += `\n\nCAHIER DES CHARGES :\n${cahierChargeContent}`;
    }
    
    const systemPrompt = `Tu es un développeur web senior expert en JavaScript interactif. Tu génères UNIQUEMENT un fichier HTML autonome (HTML + CSS + JS).
RÈGLES STRICTES :
1. Retourne UNIQUEMENT le code HTML brut. Aucune explication, aucun markdown.
2. Tout le CSS dans <style>, tout le JS dans <script> avant </body>.
3. Utilise Google Fonts (Inter, Poppins).
4. TOUS les boutons doivent avoir onclick="fonctionJS()" avec la fonction DÉFINIE dans le <script>.
5. Utilise https://images.unsplash.com/ pour les images.
Style : ${selectedStyle}.`;

    try {
        const res = await fetch('https://api.mistral.ai/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`
            },
            body: JSON.stringify({
                model: 'mistral-large-latest',
                max_tokens: 8192,
                temperature: 0.7,
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userPrompt }
                ]
            })
        });
        
        if (!res.ok) {
            let msg = `Erreur ${res.status}`;
            if (res.status === 401) msg = 'Clé API invalide';
            if (res.status === 429) msg = 'Limite atteinte';
            throw new Error(msg);
        }
        
        const data = await res.json();
        let code = data.choices?.[0]?.message?.content || '';
        
        code = code.replace(/^```(?:html)?\s*/i, '').replace(/```\s*$/i, '').trim();
        
        if (!code.includes('<html') && !code.includes('<!doctype')) {
            throw new Error('Code HTML invalide');
        }
        
        generatedCode = code;
        document.getElementById('codeOutput').value = code;
        document.getElementById('previewFrame').srcdoc = code;
        document.getElementById('outputSection').classList.add('visible');
        showTab('preview');
        
        saveToHistory(prompt, selectedStyle, code);
        showToast('Site généré !', 'success');
        
    } catch (e) {
        showError(e.message || 'Erreur génération');
    } finally {
        isGenerating = false;
        btn.disabled = false;
        btn.innerHTML = '<i class="ti ti-wand"></i> Générer le site';
        statusEl.classList.remove('visible');
    }
}

// --- Historique ---
function saveToHistory(prompt, style, code) {
    const history = JSON.parse(localStorage.getItem('genHistory') || '[]');
    history.unshift({
        id: Date.now(),
        date: new Date().toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }),
        prompt, style, code
    });
    if (history.length > 10) history.pop();
    localStorage.setItem('genHistory', JSON.stringify(history));
    renderHistory();
}

function renderHistory() {
    const history = JSON.parse(localStorage.getItem('genHistory') || '[]');
    const container = document.getElementById('historyList');
    if (!container) return;
    
    if (history.length === 0) {
        container.innerHTML = '<p class="empty-history">Aucune génération.</p>';
        return;
    }
    container.innerHTML = history.map(item => `
        <div class="history-item" onclick="loadFromHistory(${item.id})">
            <div class="h-date">${item.date}</div>
            <div class="h-prompt">${item.prompt}</div>
            <div class="h-style">${item.style}</div>
        </div>
    `).join('');
}

function loadFromHistory(id) {
    const history = JSON.parse(localStorage.getItem('genHistory') || '[]');
    const item = history.find(h => h.id === id);
    if (!item) return;
    
    document.getElementById('prompt').value = item.prompt;
    selectedStyle = item.style;
    generatedCode = item.code;
    document.getElementById('codeOutput').value = item.code;
    document.getElementById('previewFrame').srcdoc = item.code;
    document.getElementById('outputSection').classList.add('visible');
    showTab('preview');
    updateCharCount();
    showToast('Génération restaurée', 'success');
}

function clearHistory() {
    if (confirm('Vider l\'historique ?')) {
        localStorage.removeItem('genHistory');
        renderHistory();
        showToast('Historique vidé', 'success');
    }
}