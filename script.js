// ========== script.js - مع الخطوة الجديدة للتواصل عبر الواتساب ==========
const firebaseConfig = {
    apiKey: "AIzaSyDummyKeyForDatabaseOnly",
    authDomain: "minasat-hajz-asbania.firebaseapp.com",
    databaseURL: "https://minasat-hajz-asbania-default-rtdb.firebaseio.com",
    projectId: "minasat-hajz-asbania",
    storageBucket: "minasat-hajz-asbania.appspot.com",
    messagingSenderId: "12345678901",
    appId: "1:12345678901:web:fakeappid"
};

firebase.initializeApp(firebaseConfig);
const database = firebase.database();

const USERS_KEY = 'spain_visa_users';
const SESSION_KEY = 'spain_logged_user';
const FORMSPREE_URL = 'https://formspree.io/f/xeenrvgl';

// تهيئة المستخدمين محلياً
function initStorage() {
    if (!localStorage.getItem(USERS_KEY)) {
        localStorage.setItem(USERS_KEY, JSON.stringify([
            { id: 'admin1', name: 'مدير النظام', email: 'admin@espana.com', password: 'admin123', phone: '0000000000', role: 'admin' }
        ]));
    }
}

function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerText = message;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 4000);
}

function getCurrentUser() {
    const data = localStorage.getItem(SESSION_KEY);
    return data ? JSON.parse(data) : null;
}
function setCurrentUser(user) { localStorage.setItem(SESSION_KEY, JSON.stringify(user)); }
function logout() { localStorage.removeItem(SESSION_KEY); location.reload(); }

function registerUser(name, email, phone, password) {
    const users = JSON.parse(localStorage.getItem(USERS_KEY));
    if (users.find(u => u.email === email)) return { error: 'البريد الإلكتروني موجود مسبقاً' };
    const newUser = { id: Date.now().toString(), name, email, phone, password, role: 'user' };
    users.push(newUser);
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
    fetch(FORMSPREE_URL, { method: 'POST', headers: { 'Accept': 'application/json' }, body: new URLSearchParams({ '_subject': '✅ مستخدم جديد', 'الاسم': name, 'البريد': email, 'الهاتف': phone }) }).catch(e=>console.warn);
    return { success: true, user: newUser };
}

function loginUser(email, password) {
    const users = JSON.parse(localStorage.getItem(USERS_KEY));
    const user = users.find(u => u.email === email && u.password === password);
    if (user) return { success: true, user };
    return { error: 'بيانات الدخول غير صحيحة' };
}

// ضغط الصورة
function compressAndConvert(file, maxSizeMB = 0.8) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = (event) => {
            const img = new Image();
            img.src = event.target.result;
            img.onload = () => {
                const canvas = document.createElement('canvas');
                let width = img.width, height = img.height;
                const maxWidth = 700;
                if (width > maxWidth) { height = (height * maxWidth) / width; width = maxWidth; }
                canvas.width = width; canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);
                let quality = 0.7;
                let dataUrl = canvas.toDataURL('image/jpeg', quality);
                while (dataUrl.length > maxSizeMB * 1024 * 1024 && quality > 0.3) {
                    quality -= 0.1;
                    dataUrl = canvas.toDataURL('image/jpeg', quality);
                }
                resolve(dataUrl);
            };
            img.onerror = reject;
        };
        reader.onerror = reject;
    });
}

// إرسال إشعار Formspree
async function sendBookingNotification(user, appId) {
    try {
        await fetch(FORMSPREE_URL, {
            method: 'POST',
            headers: { 'Accept': 'application/json' },
            body: new URLSearchParams({ '_subject': `📄 طلب حجز جديد - ${appId}`, 'الاسم': user.name, 'البريد': user.email, 'الهاتف': user.phone, 'رقم الطلب': appId })
        });
        showToast('✅ تم إرسال الإشعار', 'success');
    } catch(e) { console.warn(e); }
}

// إنشاء طلب جديد (الخطوات أصبحت 5)
async function createApplication(user, docsBase64) {
    const appId = 'APP-' + Date.now() + '-' + Math.floor(Math.random() * 10000);
    const steps = [
        { name: 'تقديم الطلب والمستندات', completed: true, date: new Date().toISOString() },
        { name: 'التحقق من المستندات والهوية', completed: false, date: null },
        { name: 'الموافقة المبدئية', completed: false, date: null },
        { name: '📞 سنتواصل معكم قريباً على الواتساب (أقصى حد للتأخر 48 ساعة، إن تأخرنا أكثر تواصل مع الدعم)', completed: false, date: null },
        { name: 'إصدار الإقامة النهائي', completed: false, date: null }
    ];
    const newApp = {
        id: appId,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        userPhone: user.phone,
        createdAt: new Date().toISOString(),
        documents: docsBase64,
        currentStep: 0,
        steps: steps
    };
    await database.ref('applications/' + appId).set(newApp);
    await sendBookingNotification(user, appId);
    showToast(`تم تقديم المعاملة ${appId}`, 'success');
    return newApp;
}

async function getAllApplications() {
    const snapshot = await database.ref('applications').once('value');
    const data = snapshot.val();
    return data ? Object.values(data) : [];
}

async function getUserApplications(userId) {
    const all = await getAllApplications();
    return all.filter(app => app.userId === userId);
}

// تحديث خطوات الطلب (للمشرف)
async function updateApplicationStep(appId, newStepIndex) {
    const appRef = database.ref('applications/' + appId);
    const snapshot = await appRef.once('value');
    const app = snapshot.val();
    if (!app || newStepIndex <= app.currentStep) return false;
    for (let i = app.currentStep+1; i <= newStepIndex; i++) {
        if (app.steps[i]) {
            app.steps[i].completed = true;
            app.steps[i].date = new Date().toISOString();
        }
    }
    app.currentStep = newStepIndex;
    await appRef.update({ steps: app.steps, currentStep: app.currentStep });
    return true;
}

// تجديد الطلب (يعيد ضبط الخطوات عدا الأولى)
async function renewApplication(appId, newDocs, user) {
    const appRef = database.ref('applications/' + appId);
    const snapshot = await appRef.once('value');
    const app = snapshot.val();
    if (!app || app.userId !== user.id) return null;
    const resetSteps = app.steps.map((s, idx) => idx === 0 ? { ...s, completed: true, date: new Date().toISOString() } : { ...s, completed: false, date: null });
    await appRef.update({
        documents: newDocs,
        steps: resetSteps,
        currentStep: 0,
        updatedAt: new Date().toISOString()
    });
    showToast(`تم تجديد ${appId}`, 'success');
    return true;
}

// ========== دوال العرض ==========
async function renderDashboard() {
    const user = getCurrentUser();
    const myApps = await getUserApplications(user.id);
    const content = document.getElementById('dynamicContent');
    if (myApps.length === 0) {
        content.innerHTML = `<div style="text-align:center; padding:2rem;"><i class="fas fa-folder-open fa-4x"></i><p>لا توجد معاملات</p><button class="btn-primary" data-view="newBooking">+ معاملة جديدة</button></div>`;
        attachMenuEvents();
        return;
    }
    let html = `<h2>📋 طلباتي</h2>`;
    for (const app of myApps) {
        const completed = app.steps.filter(s=>s.completed).length;
        const percent = (completed/app.steps.length)*100;
        html += `<div class="app-card">
            <div><strong>${app.id}</strong> - ${app.userName}</div>
            <div class="progress-bar"><div class="progress-fill" style="width:${percent}%"></div></div>
            <button class="view-app" data-id="${app.id}">تفاصيل</button>
            <button class="renew-app" data-id="${app.id}">🔄 تجديد</button>
        </div>`;
    }
    content.innerHTML = html;
    document.querySelectorAll('.view-app').forEach(btn => btn.onclick = () => showAppDetails(btn.dataset.id));
    document.querySelectorAll('.renew-app').forEach(btn => btn.onclick = () => showRenewForm(btn.dataset.id));
    attachMenuEvents();
}

async function showAppDetails(appId) {
    const user = getCurrentUser();
    const apps = await getAllApplications();
    const app = apps.find(a => a.id === appId && a.userId === user.id);
    if (!app) return;
    let stepsHtml = '<ul>';
    app.steps.forEach(s => { 
        stepsHtml += `<li>${s.completed ? '✅' : '⏳'} ${s.name} ${s.completed ? `(${new Date(s.date).toLocaleDateString()})` : ''}</li>`;
    });
    stepsHtml += '</ul>';
    const imgs = `<div style="display:flex; gap:1rem; flex-wrap:wrap;">${app.documents.visa ? `<img src="${app.documents.visa}" width="80" style="border-radius:0.5rem;">` : ''}${app.documents.passport ? `<img src="${app.documents.passport}" width="80">` : ''}${app.documents.certificate ? `<img src="${app.documents.certificate}" width="80">` : ''}${app.documents.nationalId ? `<img src="${app.documents.nationalId}" width="80">` : ''}</div>`;
    document.getElementById('dynamicContent').innerHTML = `<button id="backDash" class="btn-primary">↩️ رجوع</button><h2>${app.id}</h2><p>${app.userName} - ${app.userPhone}</p>${imgs}<h3>مسار المعاملة</h3>${stepsHtml}`;
    document.getElementById('backDash').onclick = () => renderDashboard();
}

async function showRenewForm(appId) {
    const user = getCurrentUser();
    const apps = await getAllApplications();
    const app = apps.find(a => a.id === appId && a.userId === user.id);
    if (!app) return;
    document.getElementById('dynamicContent').innerHTML = `
        <button id="cancelRenew" class="btn-primary">إلغاء</button>
        <h2>تجديد: ${appId}</h2>
        <form id="renewForm">
            <div><label>صورة فيزا جديدة</label><input type="file" id="renewVisa" class="file-upload"></div>
            <div><label>صورة جواز جديدة</label><input type="file" id="renewPass" class="file-upload"></div>
            <div><label>شهادة جديدة</label><input type="file" id="renewCert" class="file-upload"></div>
            <div><label>بطاقة جديدة</label><input type="file" id="renewId" class="file-upload"></div>
            <button type="submit" class="btn-primary">تأكيد التجديد</button>
        </form>
    `;
    document.getElementById('cancelRenew').onclick = () => renderDashboard();
    const form = document.getElementById('renewForm');
    form.onsubmit = async (e) => {
        e.preventDefault();
        const newDocs = { ...app.documents };
        const visa = document.getElementById('renewVisa').files[0];
        const pass = document.getElementById('renewPass').files[0];
        const cert = document.getElementById('renewCert').files[0];
        const idf = document.getElementById('renewId').files[0];
        if (visa) newDocs.visa = await compressAndConvert(visa);
        if (pass) newDocs.passport = await compressAndConvert(pass);
        if (cert) newDocs.certificate = await compressAndConvert(cert);
        if (idf) newDocs.nationalId = await compressAndConvert(idf);
        await renewApplication(appId, newDocs, user);
        renderDashboard();
    };
}

function renderNewBookingForm() {
    const html = `<h2>📄 تقديم معاملة جديدة</h2>
    <form id="newBookingForm" class="booking-form">
        <div class="form-row">
            <div class="form-group"><label>📸 صورة الفيزا *</label><input type="file" id="visaImg" accept="image/*" required class="file-upload"></div>
            <div class="form-group"><label>🛂 صورة الجواز *</label><input type="file" id="passportImg" accept="image/*" required class="file-upload"></div>
            <div class="form-group"><label>🎓 الشهادة *</label><input type="file" id="certImg" accept="image/*" required class="file-upload"></div>
            <div class="form-group"><label>🆔 البطاقة *</label><input type="file" id="nationalImg" accept="image/*" required class="file-upload"></div>
        </div>
        <button type="submit" id="submitBtn" class="btn-primary">✅ إرسال الطلب</button>
        <div id="loader" style="display:none;">جاري الحفظ...</div>
    </form>`;
    document.getElementById('dynamicContent').innerHTML = html;
    const form = document.getElementById('newBookingForm');
    form.onsubmit = async (e) => {
        e.preventDefault();
        const visa = document.getElementById('visaImg').files[0];
        const passport = document.getElementById('passportImg').files[0];
        const cert = document.getElementById('certImg').files[0];
        const national = document.getElementById('nationalImg').files[0];
        if (!visa || !passport || !cert || !national) { showToast('يرجى رفع جميع المستندات', 'error'); return; }
        const submitBtn = document.getElementById('submitBtn');
        const loader = document.getElementById('loader');
        submitBtn.disabled = true; loader.style.display = 'block';
        try {
            const user = getCurrentUser();
            const [visaB64, passB64, certB64, natB64] = await Promise.all([
                compressAndConvert(visa), compressAndConvert(passport), compressAndConvert(cert), compressAndConvert(national)
            ]);
            const docs = { visa: visaB64, passport: passB64, certificate: certB64, nationalId: natB64 };
            await createApplication(user, docs);
            renderDashboard();
        } catch(err) { showToast('فشل الحفظ', 'error'); console.error(err); }
        finally { submitBtn.disabled = false; loader.style.display = 'none'; }
    };
    attachMenuEvents();
}

async function renderAdminPanel() {
    const user = getCurrentUser();
    if (user.role !== 'admin') return;
    const allApps = await getAllApplications();
    if (allApps.length === 0) {
        document.getElementById('dynamicContent').innerHTML = '<p>لا توجد طلبات بعد</p>';
        return;
    }
    let html = `<h2>🛡️ لوحة المشرف - الطلبات من جميع الأجهزة</h2>`;
    for (const app of allApps) {
        html += `<div class="app-card">
            <div><strong>${app.id}</strong> - ${app.userName} (${app.userPhone})</div>
            <div>الخطوة الحالية: ${app.currentStep+1}/${app.steps.length}</div>
            <select id="stepSelect-${app.id}" class="input-field" style="width:auto;display:inline-block;">
                ${app.steps.map((s,i) => `<option value="${i}" ${i<=app.currentStep?'disabled':''}>${s.name}</option>`).join('')}
            </select>
            <button class="adminStep" data-id="${app.id}" style="background:#1e4a76; color:white; border:none; padding:0.3rem 1rem; border-radius:1rem; margin-right:0.5rem;">تطوير الخطوة</button>
            <button class="adminImages" data-id="${app.id}" style="background:#fbbf24; border:none; padding:0.3rem 1rem; border-radius:1rem;">عرض الصور</button>
        </div>`;
    }
    document.getElementById('dynamicContent').innerHTML = html;
    document.querySelectorAll('.adminStep').forEach(btn => {
        btn.onclick = async () => {
            const id = btn.dataset.id;
            const select = document.getElementById(`stepSelect-${id}`);
            const stepIdx = parseInt(select.value);
            if (isNaN(stepIdx)) return showToast('اختر خطوة', 'error');
            const success = await updateApplicationStep(id, stepIdx);
            if (success) { showToast('تم تقدم الطلب', 'success'); renderAdminPanel(); }
            else showToast('لا يمكن التقدم', 'error');
        };
    });
    document.querySelectorAll('.adminImages').forEach(btn => {
        btn.onclick = () => {
            const id = btn.dataset.id;
            const app = allApps.find(a=>a.id===id);
            let imgs = '<div style="display:flex; flex-wrap:wrap;">';
            if (app.documents.visa) imgs += `<img src="${app.documents.visa}" width="150" style="margin:0.2rem;">`;
            if (app.documents.passport) imgs += `<img src="${app.documents.passport}" width="150">`;
            if (app.documents.certificate) imgs += `<img src="${app.documents.certificate}" width="150">`;
            if (app.documents.nationalId) imgs += `<img src="${app.documents.nationalId}" width="150">`;
            imgs += '</div><button id="closeImg" class="btn-primary">إغلاق</button>';
            document.getElementById('dynamicContent').innerHTML = imgs;
            document.getElementById('closeImg').onclick = () => renderAdminPanel();
        };
    });
}

function attachMenuEvents() {
    document.querySelectorAll('[data-view]').forEach(el => {
        el.onclick = () => {
            const view = el.getAttribute('data-view');
            if (view === 'dashboard') renderDashboard();
            else if (view === 'newBooking') renderNewBookingForm();
            document.querySelectorAll('.menu-item').forEach(m => m.classList.remove('active'));
            el.classList.add('active');
        };
    });
    const support = document.getElementById('supportBtn');
    if (support) support.onclick = () => { if(window.Tawk_API) Tawk_API.toggle(); };
}

function initMainApp() {
    const user = getCurrentUser();
    if (!user) return;
    document.getElementById('authSection').classList.add('hidden');
    document.getElementById('mainApp').classList.remove('hidden');
    document.getElementById('userNameDisplay').innerHTML = `<i class="fas fa-user-circle"></i> ${user.name}`;
    if (user.role === 'admin') {
        document.getElementById('adminPanelBtn').classList.remove('hidden');
        document.getElementById('openAdminPanel').onclick = () => renderAdminPanel();
    }
    renderDashboard();
    attachMenuEvents();
    document.getElementById('logoutMain').onclick = () => logout();
}

// أحداث المصادقة
document.getElementById('doLoginBtn').onclick = () => {
    const email = document.getElementById('loginEmail').value.trim();
    const pass = document.getElementById('loginPassword').value.trim();
    const res = loginUser(email, pass);
    if (res.success) { setCurrentUser(res.user); initMainApp(); showToast(`مرحباً ${res.user.name}`, 'success'); }
    else showToast(res.error, 'error');
};
document.getElementById('doRegisterBtn').onclick = () => {
    const name = document.getElementById('regName').value.trim();
    const email = document.getElementById('regEmail').value.trim();
    const phone = document.getElementById('regPhone').value.trim();
    const pass = document.getElementById('regPassword').value.trim();
    if (!name || !email || !phone || !pass) return showToast('جميع الحقول مطلوبة', 'error');
    const res = registerUser(name, email, phone, pass);
    if (res.success) { showToast('تم التسجيل، سجل دخول الآن', 'success'); document.getElementById('loginTab').click(); }
    else showToast(res.error, 'error');
};
document.getElementById('loginTab').onclick = () => {
    document.getElementById('loginForm').classList.remove('hidden');
    document.getElementById('registerForm').classList.add('hidden');
    document.getElementById('loginTab').classList.add('active');
    document.getElementById('registerTab').classList.remove('active');
};
document.getElementById('registerTab').onclick = () => {
    document.getElementById('registerForm').classList.remove('hidden');
    document.getElementById('loginForm').classList.add('hidden');
    document.getElementById('registerTab').classList.add('active');
    document.getElementById('loginTab').classList.remove('active');
};

initStorage();
if (getCurrentUser()) initMainApp();