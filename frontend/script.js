// UI State Management & Global Selectors
const mainBody = document.getElementById('main-body');
const introSection = document.getElementById('intro-section');
const landingSection = document.getElementById('landing-section');
const selectionSection = document.getElementById('selection-section');
const appSection = document.getElementById('app-section');
const authForm = document.getElementById('auth-form');

const video = document.getElementById('webcam');
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const startBtn = document.getElementById('start-btn');
const stopBtn = document.getElementById('stop-btn');
const fullscreenBtn = document.getElementById('fullscreen-btn');
const logoutBtn = document.getElementById('app-logout-btn');
const autoFillBtn = document.getElementById('auto-fill-btn');
const skipLoaderBtn = document.getElementById('skip-loader-btn');
const loaderStatus = document.getElementById('loader-status');
const backToSelectionBtn = document.getElementById('back-to-selection');
const backToLoginBtn = document.getElementById('back-to-login');
const introLoginBtn = document.getElementById('intro-login-btn');
const backToIntroBtn = document.getElementById('back-to-intro');
const loader = document.getElementById('loader');
const voiceToggle = document.getElementById('voice-toggle');
const vibrationToggle = document.getElementById('vibration-toggle');
const currencyToggle = document.getElementById('currency-toggle');
const modeToggleLabel = document.getElementById('mode-toggle-label');
const currencyTag = document.getElementById('currency-tag');
const statusBadge = document.getElementById('status-badge');
const listenerBadge = document.getElementById('listener-badge');
const detectionCount = document.getElementById('detection-count');
const logsContainer = document.getElementById('logs');
const appSubtitle = document.getElementById('app-subtitle');
const panelTitle = document.getElementById('panel-title');

const DEMO_EMAIL = "demo@vision.ai";
const DEMO_PASS = "vision2026";

// Global State
let currentMode = 'vision'; // 'vision' or 'currency'
let isDetecting = false;
let lastAnnounced = "";
let lastAnnounceTime = 0;
const ANNOUNCE_THRESHOLD = 4000;
let targetObject = null;
let isProcessing = false; // Flag to prevent overlapping requests

// Vision/AI variables
let recognition = null;
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

// --- Session Persistence Logic ---
const SAVE_KEYS = {
    SECTION: 'vision_ai_section',
    MODE: 'vision_ai_mode',
    LOGGED_IN: 'vision_ai_loggedin'
};

function saveSession(section, mode = null) {
    localStorage.setItem(SAVE_KEYS.SECTION, section);
    localStorage.setItem(SAVE_KEYS.LOGGED_IN, 'true');
    if (mode) localStorage.setItem(SAVE_KEYS.MODE, mode);
}

function clearSession() {
    localStorage.removeItem(SAVE_KEYS.SECTION);
    localStorage.removeItem(SAVE_KEYS.MODE);
    localStorage.removeItem(SAVE_KEYS.LOGGED_IN);
}

// 1. Navigation Flow Management (4-Step)
function navigateTo(section) {
    const sections = [introSection, landingSection, selectionSection, appSection];
    sections.forEach(s => s.classList.add('hidden'));

    // Save state (except for intro/landing which are starting points)
    if (section === 'selection' || section === 'app') {
        saveSession(section, currentMode);
    }

    if (section === 'intro') {
        introSection.classList.remove('hidden');
        mainBody.className = 'landing-body';
        stopDetection();
    } else if (section === 'landing') {
        landingSection.classList.remove('hidden');
        mainBody.className = 'landing-body';
        stopDetection();
    } else if (section === 'selection') {
        selectionSection.classList.remove('hidden');
        mainBody.className = 'landing-body';
        stopDetection();
    } else if (section === 'app') {
        appSection.classList.remove('hidden');
        mainBody.className = 'app-body';
        initApp();
    }
}

introLoginBtn.addEventListener('click', () => {
    speak("Welcome to VisionEYE. Please login to begin.");
    navigateTo('landing');
});
backToIntroBtn.addEventListener('click', () => navigateTo('intro'));
backToLoginBtn.addEventListener('click', () => navigateTo('landing'));
backToSelectionBtn.addEventListener('click', () => navigateTo('selection'));
logoutBtn.addEventListener('click', () => {
    if (confirm("Are you sure you want to log out of the neural system?")) {
        clearSession();
        navigateTo('intro');
        addLog("Logged out successfully.");
        // Clear sensitive inputs
        document.getElementById('email').value = '';
        document.getElementById('password').value = '';
    }
});

autoFillBtn.addEventListener('click', () => {
    document.getElementById('email').value = 'demo@vision.ai';
    document.getElementById('password').value = 'vision2026';
    addLog("Demo credentials auto-filled.");
});

authForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value;
    const pass = document.getElementById('password').value;
    const error = document.getElementById('error-msg');

    // Simple validation for personal email use
    const isValidEmail = email.includes('@') && email.length > 5;
    const isValidPass = pass.length >= 6;

    if (isValidEmail && isValidPass) {
        addLog(`System identifying user: ${email}`);
        speak("Login successful. Select your vision mode.");
        navigateTo('selection');
    } else {
        error.textContent = "Please enter a valid email and a password of at least 6 characters.";
        error.style.display = 'block';
        setTimeout(() => { error.style.display = 'none'; }, 3000);
    }
});

document.querySelectorAll('.choice-card').forEach(card => {
    card.addEventListener('click', () => {
        currentMode = card.getAttribute('data-mode');
        
        if (currentMode === 'currency') {
            speak("Currency Mode activated. Place a note in front of the camera.");
        } else {
            speak("Vision Mode activated. Initializing obstacle awareness.");
        }
        
        navigateTo('app');
    });
});

// 2. Mode Management
function setMode(mode) {
    currentMode = mode;
    if (mode === 'currency') {
        appSection.classList.add('mode-currency');
        currencyToggle.checked = true;
        currencyTag.classList.remove('hidden');
        appSubtitle.textContent = "Neural Banknote Audit";
        panelTitle.textContent = "Currency Log";
    } else {
        appSection.classList.remove('mode-currency');
        currencyToggle.checked = false;
        currencyTag.classList.add('hidden');
        appSubtitle.textContent = "AI-Powered Obstacle Awareness";
        panelTitle.textContent = "Recent Audio Alerts";
    }
}

currencyToggle.addEventListener('change', () => {
    setMode(currencyToggle.checked ? 'currency' : 'vision');
});

// 3. Application Engine (Connecting to app.py)
async function initApp() {
    setMode(currentMode);
    loader.style.display = 'flex'; 
    try {
        statusBadge.textContent = "Connecting to Local AI...";
        addLog("Attempting to connect to backend server...");
        
        // Try to find the backend on common local addresses
        const endpoints = ['http://127.0.0.1:5000/status', 'http://localhost:5000/status', window.location.origin.replace(':3000', ':5000') + '/status'];
        let success = false;
        
        for (const url of endpoints) {
            try {
                loaderStatus.textContent = `Testing AI Port: ${url.split('/')[2]}...`;
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 2000);
                const resp = await fetch(url, { signal: controller.signal });
                clearTimeout(timeoutId);
                const data = await resp.json();
                if (data.status === 'online') {
                    success = true;
                    // Update global base URL for future requests
                    window.BACKEND_URL = url.replace('/status', '');
                    break;
                }
            } catch(e) {}
        }

        if (success) {
            loader.style.display = 'none';
            statusBadge.textContent = "Local Brain Active";
            statusBadge.style.color = "#10b981";
            addLog("Backend connected successfully.");
        } else {
            throw new Error("Could not reach backend");
        }
    } catch (err) {
        loader.style.display = 'none'; 
        statusBadge.textContent = "Backend Offline";
        statusBadge.style.color = "#ec4899";
        if (err.name === 'AbortError') {
            addLog("Error: Backend is taking too long to respond. Check your terminal.");
        } else {
            addLog("Error: Backend server not found. Run 'python app.py' first.");
        }
        speak("System offline. Please check your local server.");
    }
    if (!recognition) initVoiceCommands();
}

if (skipLoaderBtn) {
    skipLoaderBtn.addEventListener('click', () => {
        loader.style.display = 'none';
        addLog("Manual override: System started without backend heartbeat.");
        statusBadge.textContent = "AI Ready (Manual)";
    });
}

function initVoiceCommands() {
    if (!SpeechRecognition) {
        addLog("Voice commands NOT supported in this browser.");
        return;
    }
    
    recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onstart = () => {
        addLog("🎤 Voice guidance active. Say 'Find [Object]'...");
    };

    recognition.onresult = (event) => {
        const cmd = event.results[event.results.length-1][0].transcript.toLowerCase();
        addLog(`Voice heard: "${cmd}"`);
        
        if (cmd.includes("start")) {
            startBtn.click();
        } else if (cmd.includes("stop") || cmd.includes("pause")) {
            stopBtn.click();
        } else if (cmd.includes("find") || cmd.includes("search") || cmd.includes("where is")) {
            const words = cmd.split(" ");
            const keywords = ["find", "search", "where", "is"];
            const index = words.findIndex(w => keywords.includes(w));
            const target = words.slice(index + 1).filter(w => !["is", "the", "a", "for", "me"].includes(w)).join(" ");
            
            if (target) {
                targetObject = target.trim();
                speak(`Searching for ${targetObject}`);
                addLog(`🎯 Target: ${targetObject}`);
                statusBadge.textContent = `🎯 Finding: ${targetObject}`;
                statusBadge.style.color = "var(--accent-cyan)";
            }
        } else if (cmd.includes("clear") || cmd.includes("reset") || cmd.includes("all objects")) {
            targetObject = null;
            speak("Target cleared. Detecting all objects.");
            addLog("Target cleared.");
            statusBadge.textContent = "Local Brain Active";
            statusBadge.style.color = "var(--success)";
        }
    };

    recognition.onerror = (event) => {
        addLog(`Voice Error: ${event.error}`);
        if (event.error === 'not-allowed') {
            speak("Microphone permission denied. Please allow camera and microphone access.");
        }
    };

    // Auto-restart if it stops
    recognition.onend = () => {
        if (recognition) {
            try {
                recognition.start();
            } catch (e) {
                // Already started or busy
            }
        }
    };

    try {
        recognition.start();
    } catch (e) {
        console.error("Recognition start failed:", e);
    }
}

// 4. Core Camera & Logic
async function startCamera() {
    try {
        const constraints = {
            video: {
                facingMode: 'environment',
                width: { ideal: 1280 },
                height: { ideal: 720 },
                frameRate: { ideal: 30 }
            }
        };
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        video.srcObject = stream;
        return new Promise(r => video.onloadedmetadata = () => {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            r();
        });
    } catch(e) { alert("Camera failed."); }
}

function stopDetection() {
    isDetecting = false;
    startBtn.disabled = false;
    stopBtn.disabled = true;
    if (video.srcObject) video.srcObject.getTracks().forEach(t => t.stop());
    video.srcObject = null;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
}

startBtn.addEventListener('click', async () => {
    startBtn.disabled = true;
    loader.style.display = 'none'; // Force hide loader on start
    await startCamera();
    isDetecting = true;
    stopBtn.disabled = false;
    detectLoop();
    addLog("Vision loop activated.");
    speak("System online.");
});

stopBtn.addEventListener('click', stopDetection);

fullscreenBtn.addEventListener('click', () => {
    appSection.classList.toggle('fullscreen-active');
    const isActive = appSection.classList.contains('fullscreen-active');
    fullscreenBtn.classList.toggle('fullscreen-btn-active', isActive);
    
    if (isActive) {
        if (document.documentElement.requestFullscreen) {
            document.documentElement.requestFullscreen().catch(e => console.error(e));
        }
        speak("Immersive fullscreen mode activated.");
        addLog("Fullscreen activated.");
    } else {
        if (document.fullscreenElement) {
            document.exitFullscreen().catch(e => console.error(e));
        }
        speak("Exiting fullscreen.");
        addLog("Fullscreen deactivated.");
    }
});

// Sync UI state if user exits via browser (e.g., ESC key)
document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && appSection.classList.contains('fullscreen-active')) {
        appSection.classList.remove('fullscreen-active');
        fullscreenBtn.classList.remove('fullscreen-btn-active');
        speak("Exiting fullscreen.");
        addLog("Fullscreen deactivated.");
    }
});

async function detectLoop() {
    if (!isDetecting || isProcessing) {
        requestAnimationFrame(detectLoop);
        return;
    }

    isProcessing = true;
    
    // Capture Frame - Ensure dimensions are valid
    if (video.videoWidth === 0 || video.videoHeight === 0) {
        requestAnimationFrame(detectLoop);
        return;
    }

    const frameCanvas = document.createElement('canvas');
    frameCanvas.width = video.videoWidth;
    frameCanvas.height = video.videoHeight;
    frameCanvas.getContext('2d').drawImage(video, 0, 0);
    const dataUrl = frameCanvas.toDataURL('image/jpeg', 0.5);

    const baseUrl = window.BACKEND_URL || 'http://127.0.0.1:5000';
    try {
        const response = await fetch(`${baseUrl}/detect`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ image: dataUrl, mode: currentMode })
        });
        
        if (response.ok) {
            const detections = await response.json();
            if (loader.style.display !== 'none') loader.style.display = 'none';
            drawResults(detections);
            handleAlerts(detections);
        }
    } catch (err) { 
        console.error("Detection Failed:", err); 
    } finally {
        isProcessing = false;
        requestAnimationFrame(detectLoop);
    }
}

function drawResults(detections) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    detectionCount.textContent = `${detections.length} Objects`;

    detections.forEach(det => {
        const [x1, y1, x2, y2] = det.bbox;
        const w = x2 - x1;
        const h = y2 - y1;
        
        ctx.strokeStyle = currentMode === 'currency' ? "#f59e0b" : "#6366f1";
        ctx.lineWidth = 4;
        ctx.strokeRect(x1, y1, w, h);

        ctx.fillStyle = currentMode === 'currency' ? "#f59e0b" : "#6366f1";
        
        // Handle targeting visuals
        let isTarget = false;
        if (targetObject && det.class.toLowerCase().includes(targetObject.toLowerCase())) {
            isTarget = true;
            ctx.strokeStyle = "var(--accent-cyan)";
            ctx.lineWidth = 8;
        }

        const label = `${det.class} ${Math.round(det.confidence * 100)}%`;
        const textWidth = ctx.measureText(label).width;
        ctx.fillRect(x1, y1 > 20 ? y1 - 25 : y1, textWidth + 10, 25);

        ctx.fillStyle = "#fff";
        ctx.font = "bold 14px Outfit";
        ctx.fillText(label, x1 + 5, y1 > 20 ? y1 - 8 : y1 + 17);
        
        if (isTarget) {
            ctx.strokeRect(x1, y1, w, h);
        }
    });
}

function handleAlerts(detections) {
    if (detections.length === 0) return;
    
    // 1. If we have a target, prioritize it
    if (targetObject) {
        const match = detections.find(d => d.class.toLowerCase().includes(targetObject.toLowerCase()));
        if (match) {
            const now = Date.now();
            if (now - lastAnnounceTime > 2000) { // Faster feedback for targeted items
                const [x1, y1, x2, y2] = match.bbox;
                const centerX = (x1 + x2) / 2;
                const pos = centerX < canvas.width/3 ? "on your left" : (centerX > (canvas.width*2)/3 ? "on your right" : "straight ahead");
                
                speak(`${targetObject} is ${pos}.`);
                vibrate(centerX > canvas.width/3 && centerX < (canvas.width*2)/3 ? 500 : 100);
                lastAnnounceTime = now;
            }
            return; // Don't announce other things if target found
        }
    }

    // 2. Normal alert logic
    const top = detections[0];
    const now = Date.now();
    
    if (now - lastAnnounceTime > ANNOUNCE_THRESHOLD || (top.class !== lastAnnounced && !targetObject)) {
        let label = top.class;
        if (currentMode === 'currency') {
            label = `${top.class} Rupee`;
        }
        
        const msg = `${label} detected.`;
        speak(msg);
        addLog(`Alert: ${msg}`);
        lastAnnounced = top.class;
        lastAnnounceTime = now;
        vibrate(200);
    }
}

// 5. Utility Functions
function speak(t) { 
    if (!voiceToggle.checked || !window.speechSynthesis) return; 
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(t)); 
}

function addLog(m) {
    const item = document.createElement('div');
    item.className = 'log-item';
    item.textContent = `${new Date().toLocaleTimeString()} - ${m}`;
    const p = logsContainer.querySelector('.placeholder');
    if (p) p.remove();
    logsContainer.prepend(item);
    if (logsContainer.children.length > 15) logsContainer.removeChild(logsContainer.lastChild);
}

function vibrate(ms) { if (vibrationToggle.checked && navigator.vibrate) navigator.vibrate(ms); }

// --- Initial Load Logic ---
window.addEventListener('DOMContentLoaded', () => {
    const isLoggedIn = localStorage.getItem(SAVE_KEYS.LOGGED_IN);
    const savedSection = localStorage.getItem(SAVE_KEYS.SECTION);
    const savedMode = localStorage.getItem(SAVE_KEYS.MODE);

    if (isLoggedIn === 'true' && savedSection) {
        if (savedMode) currentMode = savedMode;
        navigateTo(savedSection);
        addLog(`System restored to ${savedSection} mode.`);
    } else {
        navigateTo('intro');
    }
});
