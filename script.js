// ================= 核心状态数据 =================
let state = {
  profile: { name: '我', avatar: '' },
  dreams: [], // 梦角数组
  cards: [],  // 字卡数组
  categories: [{ id: 'default', name: '默认' }],
  chatSessions: {}, // 聊天记录 { dreamId: [ {from, text, time} ] },
  currentChatId: null, // 当前正在聊天的梦角ID
  currentEditDreamId: null // 当前正在编辑的梦角ID
};

// 初始化 IndexedDB 存储（大容量版）
localforage.config({
  driver: [localforage.INDEXEDDB, localforage.LOCALSTORAGE],
  name: 'MyNewApp'
});

// 读取保存的数据
async function loadState() {
  try {
    const saved = await localforage.getItem('myAppState');
    if (saved) {
      state = Object.assign(state, saved);
    }
  } catch (e) {
    console.log('读取数据失败', e);
  }

  // 👇 极其强壮的防崩溃清理（把 null 全都转成默认值）
  if (!state.profile) state.profile = { name: '我', avatar: '', status: '在线' };
  if (!state.dreams || !Array.isArray(state.dreams)) state.dreams = [];
  if (!state.cards || !Array.isArray(state.cards)) state.cards = [];
  if (!state.categories || !Array.isArray(state.categories)) state.categories = [{ id: 'default', name: '默认' }];
  if (!state.chatSessions || typeof state.chatSessions !== 'object') state.chatSessions = {};
  if (!state.stickerGroups || !Array.isArray(state.stickerGroups)) state.stickerGroups = [];
  if (!state.schedules || !Array.isArray(state.schedules)) state.schedules = [];
  if (!state.mails || !Array.isArray(state.mails)) state.mails = [];
  if (!state.diaries || !Array.isArray(state.diaries)) state.diaries = [];
  if (!state.settings || typeof state.settings !== 'object') state.settings = {};
  if (!state.pokes || !Array.isArray(state.pokes)) state.pokes = ["拍了拍对方", "戳了戳脸颊"];
  if (!state.nicknameLibrary || !Array.isArray(state.nicknameLibrary)) state.nicknameLibrary = [];
  if (!state.likedAvatars || !Array.isArray(state.likedAvatars)) state.likedAvatars = [];

  // 清理梦角里的脏数据
  state.dreams = state.dreams.filter(d => d !== null && d !== undefined);
  state.dreams.forEach(d => { 
    if (!d.statuses || !Array.isArray(d.statuses)) d.statuses = []; 
    if (!d.currentStatus) d.currentStatus = '在线'; 
  });

  renderAll();
  setTimeout(() => { try { applyBeautifySettings(); } catch(e) {} }, 500);

  // 👇 强制进聊天逻辑
  if (state.dreams.length > 0) {
    // 如果上次聊的梦角丢了，直接强行拉第一个梦角
    if (!state.currentChatId || !state.dreams.some(d => d.id === state.currentChatId)) {
      state.currentChatId = state.dreams[0].id;
    }
    openChat(state.currentChatId);
  } else {
    // 🚨 如果连一个梦角都没有，直接给你自动创建一个默认梦角！
    // 这样就算数据全丢了，一进来也是聊天界面，绝对不会再看到通讯录。
    const defaultDream = {
      id: 'd_default_' + Date.now(),
      name: '梦角',
      avatar: '',
      statuses: ['在线'],
      currentStatus: '在线',
      balance: 100
    };
    state.dreams.push(defaultDream);
    state.currentChatId = defaultDream.id;
    saveState();
    openChat(state.currentChatId);
  }
}

// 保存数据
function saveState() {
  try {
    // 直接用 JSON.stringify，不弹任何警告
    const dataStr = JSON.stringify(state);
    
    // 放入后台默默保存
    localforage.setItem('myAppState', JSON.parse(dataStr)).catch(err => {
      console.error('❌ 保存失败:', err); 
      // 如果真想看报错，按 F12 看控制台，别弹窗了
    });
  } catch (err) {
    console.error('❌ 保存异常:', err);
  }
}

// ================= 顶部导航栏交互（APP兼容增强版） =================
const dreamAvatarBtn = document.getElementById('dreamAvatarBtn');
const dreamDropdown = document.getElementById('dreamDropdown');
const extendMenuBtn = document.getElementById('extendMenuBtn');
const extendedMenu = document.getElementById('extendedMenu');
const arrowIcon = document.getElementById('arrowIcon');

// 1. 点击左上角头像
if (dreamAvatarBtn) {
  dreamAvatarBtn.onclick = function(e) {
    if (e) e.stopPropagation();
    if (state.dreams.length === 0) {
      if (dreamDropdown) dreamDropdown.classList.remove('show');
      showToast('暂无梦角，请前往通讯录添加');
      return;
    }
    
    dreamDropdown.innerHTML = '';
    state.dreams.forEach(dream => {
      const item = document.createElement('div');
      item.className = 'dream-item';
      item.onclick = function(ev) { 
        if(ev) ev.stopPropagation();
        openChat(dream.id); 
      };
      item.innerHTML = `
        <div class="avatar-circle" style="${dream.avatar ? `background-image:url(${dream.avatar});background-size:cover;background-position:center;` : ''}">${dream.avatar ? '' : dream.name.charAt(0)}</div>
        <div style="display: flex; align-items: baseline; gap: 6px; flex: 1; min-width: 0;">
          <div class="name" style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 60px;">${dream.name}</div>
          <div class="status" style="font-size: 10px; color: #999; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${dream.currentStatus || '在线'}</div>
        </div>
      `;
      dreamDropdown.appendChild(item);
    });
    
    dreamDropdown.classList.toggle('show');
    extendedMenu.classList.remove('show');
    arrowIcon.classList.remove('open');
  };
}

// 2. 点击右上角展开箭头
if (extendMenuBtn) {
  extendMenuBtn.onclick = function(e) {
    if (e) e.stopPropagation();
    extendedMenu.classList.toggle('show');
    arrowIcon.classList.toggle('open');
    if (dreamDropdown) dreamDropdown.classList.remove('show');
  };
}

// 3. 点击空白处关闭所有菜单
document.addEventListener('click', function() {
  if (dreamDropdown) dreamDropdown.classList.remove('show');
  if (extendedMenu) extendedMenu.classList.remove('show');
  if (arrowIcon) arrowIcon.classList.remove('open');
});

// 4. 阻止点击菜单内部时误触关闭
if (dreamDropdown) {
  dreamDropdown.onclick = function(e) { if (e) e.stopPropagation(); };
}
if (extendedMenu) {
  extendedMenu.onclick = function(e) { if (e) e.stopPropagation(); };
}

// ================= 页面路由 =================
function navigateTo(pageId) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById(pageId).classList.add('active');

    if (pageId === 'pageCalendar') {
    renderCalendar();
  }

    if (pageId === 'pageMailbox') {
    switchMailTab('inbox'); // 默认打开收件箱
  }
  
  // 隐藏底部栏，只有聊天页显示
  const bottomBar = document.getElementById('bottomBar');
  if (pageId === 'pageChat') {
    bottomBar.style.display = 'flex';
  } else {
    bottomBar.style.display = 'none';
  }

  // 切换页面时执行对应渲染
  if (pageId === 'pageContacts') renderContacts();
    if (pageId === 'pageSettings') {
    if (state.settings && state.settings.pushEnabled) {
      document.getElementById('pushToggle').classList.add('on');
    } else {
      document.getElementById('pushToggle').classList.remove('on');
    }
  }
  if (pageId === 'pageChatSetting') initChatSettingPage();
  if (pageId === 'pageUserProfile') renderUserProfile();
  if (pageId === 'pageWordCards') renderCards();
  if (pageId === 'pageStickers') renderStickers();
  if (pageId === 'pageChat') renderChatMessages();
  if (pageId === 'pageFavorites') renderFavoritesPage();
  if (pageId === 'pageAvatar') renderAvatarLib();
  if (pageId === 'pageBeautify') initBeautifyPage();
  if (pageId === 'pageChatSettings') initChatSettingsPage();
  if (pageId === 'pageScrapbook') { renderDiaryCover(); renderDiaryList(); }
  if (pageId === 'pageNickname') renderNicknameLib();
}

// ================= 渲染全局 =================
function renderAll() {
  // ===== 修复顶部用户头像 =====
  const uName = state.profile.name || '我';
  const uStatus = state.profile.status || '在线';
  document.getElementById('topUserName').textContent = uStatus;
  
  const uAvatar = document.getElementById('topUserAvatar');
  if (state.profile.avatar) {
    uAvatar.innerHTML = `<img src="${state.profile.avatar}" style="width:100%; height:100%; border-radius:50%; object-fit:cover;" onerror="this.parentNode.innerHTML='${uName.charAt(0)}'">`;
    uAvatar.style.background = 'none';
  } else {
    uAvatar.innerHTML = uName.charAt(0);
    uAvatar.style.background = '#ffe0e8';
    uAvatar.style.color = '#d6336c';
  }

  // ===== 修复顶部梦角头像 =====
  if (state.currentChatId) {
    const d = state.dreams.find(x => x.id === state.currentChatId);
    if (d) {
      document.getElementById('topDreamName').textContent = d.currentStatus || d.status || '在线';
      const dAvatar = document.getElementById('topDreamAvatar');
      
      if (d.avatar) {
        dAvatar.innerHTML = `<img src="${d.avatar}" style="width:100%; height:100%; border-radius:50%; object-fit:cover;" onerror="this.parentNode.innerHTML='${d.name.charAt(0)}'">`;
        dAvatar.style.background = 'none';
      } else {
        dAvatar.innerHTML = d.name.charAt(0);
        dAvatar.style.background = '#e1ebf5';
        dAvatar.style.color = '#007aff';
      }
    }
  }
}

// ================= 1. 用户信息功能 =================
function renderUserProfile() {
  document.getElementById('userNameInput').value = state.profile.name;
  const img = document.getElementById('userAvatarPreview');
  if (state.profile.avatar) img.src = state.profile.avatar;
  document.getElementById('userStatusInput').value = state.profile.status || '在线';
}

function handleUserAvatar(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    state.profile.avatar = ev.target.result;
    document.getElementById('userAvatarPreview').src = ev.target.result;
    saveState();
    renderAll();
  };
  reader.readAsDataURL(file);
}

function saveUserProfile() {
  state.profile.name = document.getElementById('userNameInput').value.trim() || '我';
  state.profile.status = document.getElementById('userStatusInput').value.trim() || '在线';
  saveState();
  renderAll();
  showToast('个人信息已保存');
  goBack();
}

// ================= 2. 通讯录功能 =================
function renderContacts() {
  const list = document.getElementById('contactList');
  if (!list) return;
  
  if (!state.dreams || state.dreams.length === 0) {
    list.innerHTML = '<div style="text-align:center;color:#999;padding-top:50px;">空空如也，点右上角 + 添加梦角</div>';
    return;
  }
  
  let html = '';
  state.dreams.forEach(d => {
    // 强行把样式写死在标签里，谁也拦不住它显示
    html += `
      <div onclick="openEditDreamRole('${d.id}')" style="display:flex; align-items:center; padding:14px 16px; background:#fff; border-radius:12px; margin-bottom:12px; box-shadow:0 2px 8px rgba(0,0,0,0.04); border:1px solid #e5e5ea; cursor:pointer; box-sizing:border-box; width:100%;">
        <img src="${d.avatar || 'data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2750%27 height=%2750%27 viewBox=%270 0 50 50%27%3E%3Ccircle cx=%2725%27 cy=%2725%27 r=%2725%27 fill=%27%23ffe0e8%27/%3E%3Ctext x=%2725%27 y=%2730%27 text-anchor=%27middle%27 fill=%27%23d6336c%27 font-size=%2720%27%3E💜%3C/text%3E%3C/svg%3E'}" style="width:50px;height:50px;border-radius:50%;object-fit:cover;margin-right:14px;flex-shrink:0;border:2px solid #e5e5ea;">
        <div style="flex:1; min-width:0;">
          <div style="font-size:16px; font-weight:600; color:#1d1d1f; margin-bottom:4px;">${d.name || '未命名'}</div>
          <div style="font-size:12px; color:#86868b;">${d.currentStatus || '在线'}</div>
        </div>
        <div style="color:#007aff; font-size:14px; padding:10px; font-weight:600;" onclick="event.stopPropagation();openChat('${d.id}')">去聊天 ›</div>
      </div>
    `;
  });
  
  list.innerHTML = html;
}

function openEditDreamRole(id = null) {
  state.currentEditDreamId = id;
  const d = id ? state.dreams.find(x => x.id === id) : null;
  
  document.getElementById('editDreamTitle').textContent = id ? '编辑梦角' : '新增梦角';
  document.getElementById('dreamNameInput').value = d ? d.name : '';
    window._dreamStatusCollapsed = true;
  window._tempStatuses = (d && d.statuses && Array.isArray(d.statuses)) ? d.statuses.slice() : [];
  renderDreamStatusList();
  document.getElementById('dreamAvatarPreview').src = d && d.avatar ? d.avatar : 'data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2780%27 height=%2780%27 viewBox=%270 0 80 80%27%3E%3Ccircle cx=%2740%27 cy=%2740%27 r=%2740%27 fill=%27%23ffe0e8%27/%3E%3Ctext x=%2740%27 y=%2744%27 text-anchor=%27middle%27 fill=%27%23d6336c%27 font-size=%2728%27%3E💜%3C/text%3E%3C/svg%3E';
  document.getElementById('deleteDreamBtn').style.display = id ? 'block' : 'none';
  
  navigateTo('pageEditDreamRole');
}

function handleDreamAvatar(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => { document.getElementById('dreamAvatarPreview').src = ev.target.result; };
  reader.readAsDataURL(file);
}

function saveDreamRole() {
  const name = document.getElementById('dreamNameInput').value.trim();
  const avatar = document.getElementById('dreamAvatarPreview').src;
  if (!name) return showToast('请输入名字');
  
  if (state.currentEditDreamId) {
    const d = state.dreams.find(x => x.id === state.currentEditDreamId);
    if (d) { 
      d.name = name; 
      d.avatar = avatar; 
      d.statuses = window._tempStatuses || [];
      if (!d.currentStatus && d.statuses.length > 0) d.currentStatus = d.statuses[0];
    }
  } else {
    state.dreams.push({ 
      id: 'd_' + Date.now(), 
      name, 
      avatar, 
      statuses: window._tempStatuses || [],
      currentStatus: (window._tempStatuses && window._tempStatuses.length > 0) ? window._tempStatuses[0] : '在线',
      balance: 100 
    }); 
  }
  saveState();
  renderContacts();
  renderAll();
  showToast('保存成功');
  navigateTo('pageContacts');
}

function deleteDreamRole() {
  if (!confirm('确定删除该梦角及所有聊天记录吗？')) return;
  state.dreams = state.dreams.filter(x => x.id !== state.currentEditDreamId);
  delete state.chatSessions[state.currentEditDreamId];
  if (state.currentChatId === state.currentEditDreamId) state.currentChatId = null;
  saveState();
  renderContacts();
  renderAll();
  navigateTo('pageContacts');
}

// ================= 3. 聊天功能 =================
function openChat(id) {
  state.currentChatId = id;
  saveState(); // 记住当前聊天对象
  
  // 👇 核心：每次切换聊天，重置只渲染最近 50 条
  window._chatRenderLimit = 50;

  dreamDropdown.classList.remove('show');
  navigateTo('pageChat');
  
  renderAll(); 
}

window._chatRenderLimit = 50; // 全局变量，控制渲染条数

window._chatRenderLimit = 50;

function renderChatMessages() {
  const container = document.getElementById('chatMessageContainer');
  const msgs = state.chatSessions[state.currentChatId] || [];
  
  if (msgs.length === 0) {
    container.innerHTML = '<div style="text-align:center;color:#999;font-size:13px;margin-top:50px;">开始聊天吧</div>';
    return;
  }

  const limit = window._chatRenderLimit || 50;
  const startIndex = Math.max(0, msgs.length - limit);
  const msgsToRender = msgs.slice(startIndex);

  const isAtBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 100;
  const oldScrollHeight = container.scrollHeight;
  const oldScrollTop = container.scrollTop;

  const dream = state.dreams.find(x => x.id === state.currentChatId);
  const dreamName = dream ? dream.name : '梦';
  const dreamAvatar = dream && dream.avatar ? dream.avatar : `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40' viewBox='0 0 40 40'%3E%3Ccircle cx='20' cy='20' r='20' fill='%23ffe0e8'/%3E%3Ctext x='20' y='25' text-anchor='middle' fill='%23d6336c' font-size='16'%3E${dreamName.charAt(0)}%3C/text%3E%3C/svg%3E`;
  const userName = state.profile.name || '我';
  const userAvatar = state.profile.avatar ? state.profile.avatar : `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40' viewBox='0 0 40 40'%3E%3Ccircle cx='20' cy='20' r='20' fill='%23e8e8ed'/%3E%3Ctext x='20' y='25' text-anchor='middle' fill='%2386868b' font-size='16'%3E${userName.charAt(0)}%3C/text%3E%3C/svg%3E`;

  const bSet = state.settings || {};
  const uBg = bSet.globalBubbleUser || '#007aff';
  const dBg = bSet.globalBubbleDream || '#ffffff';
  const fColor = bSet.globalFontColor || '#1d1d1f';
  const hasCustomCSS = bSet.globalChatCSS && bSet.globalChatCSS.trim().length > 0;
  const subColor = bSet.globalSubTextColor || '#b0b0b0';

  let bubbleClass = '';
  if (!hasCustomCSS) {
    if (bSet.globalBubbleStyle === 'glass') bubbleClass = 'bubble-glass';
    if (bSet.globalBubbleStyle === 'handdrawn') bubbleClass = 'bubble-handdrawn';
  }

  container.innerHTML = msgsToRender.map((m, i) => {
    const realIndex = startIndex + i; 

    if (m.from === 'system') return `<div data-msg-index="${realIndex}" style="text-align:center; margin:12px 0; font-size:12px; color:${subColor};">${m.text}</div>`;
    
    if (m.type === 'poke') {
      const pokeName = m.senderName || (m.from === 'user' ? '我' : dreamName);
      return `<div data-msg-index="${realIndex}" style="text-align:center; margin:12px 0; font-size:12px; color:${subColor};"><span style="font-weight:600;">${pokeName}</span> ${m.text}</div>`;
    }

    if (m.type === 'choice') {
      const isAnswered = m.answer !== null;
      let optionsHtml = m.options.map(opt => {
        const isPicked = m.answer === opt;
        return `<div style="padding:8px 12px; margin-top:6px; border-radius:8px; font-size:13px; 
          background:${isPicked ? 'rgba(0,122,255,0.1)' : '#f5f5f7'}; 
          color:${isPicked ? '#007aff' : '#333'};
          border:1px solid ${isPicked ? '#007aff' : 'transparent'};">
          ${opt} ${isPicked ? '<span style="float:right;">✓</span>' : ''}
        </div>`;
      }).join('');

      return `<div data-msg-index="${realIndex}" style="display:flex; justify-content:flex-end; margin-bottom:12px; width:100%;">
        <div style="width:240px;background:#fff;border-radius:12px;padding:16px;box-shadow:0 4px 14px rgba(0,0,0,0.05);border:1px solid #e5e5ea;">
          <div style="font-size:14px;font-weight:600;color:#1d1d1f;margin-bottom:12px;">📊 抉择</div>
          <div style="font-size:13px;color:#333;margin-bottom:10px;">${m.question}</div>
          ${optionsHtml}
          ${isAnswered ? `<div style="margin-top:12px; font-size:12px; color:#86868b; text-align:right;">对方选择了：${m.answer}</div>` : ''}
        </div>
      </div>`;
    }

    const isUser = m.from === 'user';
    const avatar = isUser ? userAvatar : dreamAvatar;
    const isSticker = m.type === 'sticker';
    
    if (m.type === 'redpacket' || m.type === 'dream_redpacket' || m.type === 'gift' || m.type === 'dream_gift') {
      const isRp = m.type === 'redpacket' || m.type === 'dream_redpacket';
      const amount = isUser ? (isRp ? m.totalAmount : m.totalPrice) : (m.amount || 0);
      const count = m.count || 1;
      const title = isUser ? (isRp ? '我发的红包' : '我送的礼物') : (isRp ? `${dreamName} 发的红包` : `${dreamName} 送的礼物`);
      const msgText = isRp ? (m.message || '大吉大利，恭喜发财') : (m.giftName || '神秘礼物') + ' ×' + count;

      const iconSvg = isRp 
        ? `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#1d1d1f" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>`
        : `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#1d1d1f" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="4" rx="1"></rect><path d="M12 8v13"></path><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"></path><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"></path></svg>`;

      let statusText = '';
      if (m.refunded) {
        statusText = isRp ? '已退回' : '已拒收';
      } else if (isUser) {
        if (m.claimed && m.claimed.length > 0) {
          statusText = isRp ? '已领 1/1' : '已领取';
        } else {
          statusText = isRp ? '已领 0/1' : '待领取';
        }
      } else {
        statusText = m.claimed ? '已领取' : (isRp ? '待领取' : '待收下');
      }

      const clickAction = isUser 
        ? (isRp ? `openRedPacketDetail('${m.packetId}')` : `openGiftDetail('${m.packetId}')`) 
        : `openClaimDreamPacketModal('${m.packetId}', ${realIndex})`;

      return `<div data-msg-index="${realIndex}" style="display:flex; justify-content:${isUser ? 'flex-end' : 'flex-start'}; margin-bottom:16px; width:100%;">
        ${!isUser ? `<img src="${avatar}" style="width: 36px; height: 36px; border-radius: 50%; object-fit: cover; flex-shrink: 0; margin-right: 10px;">` : ''}
        <div onclick="${clickAction}" style="width:210px; background:#f8f8fa; border-radius:12px; padding:14px 16px; cursor:pointer; box-shadow:0 2px 10px rgba(0,0,0,0.02);">
          <div style="display:flex; align-items:center; gap:8px; margin-bottom:8px;">
            ${iconSvg}
            <span style="font-size:15px; font-weight:600; color:#1d1d1f;">${title}</span>
          </div>
          <div style="font-size:14px; color:#1d1d1f; margin-bottom:12px; word-break:break-all; line-height:1.4;">${msgText}</div>
          <div style="font-size:12px; color:#999;">
             ${!isRp ? `${amount.toFixed(2)} 元 · ` : ''} ${statusText}
          </div>
        </div>
        ${isUser ? `<img src="${avatar}" style="width: 36px; height: 36px; border-radius: 50%; object-fit: cover; flex-shrink: 0; margin-left: 10px;">` : ''}
      </div>`;
    }

    let addedToCardHtml = '';
    if (isUser && m.addedToCard) {
      addedToCardHtml = `<div style="margin-top: 4px; font-size: 10px; color: ${subColor}; font-style: italic;">此句已被 ${dreamName} 添加至字卡库</div>`;
    }

    let advancedQuoteHtml = '';
    if (m.quoteAdvanced) {
      advancedQuoteHtml = `<div style="margin-bottom: 4px; font-size: 10px; color: ${subColor}; font-style: italic;">${dreamName} 引用了你以前说的一句话</div>`;
    }
    
    const date = new Date(m.time || Date.now());
    const timeStr = String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0');
    
    let statusHtml = '';
    if (isUser) {
      const statusText = m.status === 'read' ? '已读' : '未读';
      statusHtml = `<span style="font-size:9px; color:${subColor}; display:block; text-align:right; margin-top:4px;">${statusText} &nbsp; ${timeStr}</span>`;
    } else {
      statusHtml = `<span style="font-size:9px; color:${subColor}; display:block; margin-top:4px; text-align:left;">${timeStr}</span>`;
    }

    let bubbleContent = m.text;
    if (isSticker) {
      bubbleContent = `<img src="${m.stickerData}" style="max-width:120px; max-height:120px; border-radius:8px; object-fit:contain; display:block;">`;
    } else if (m.type === 'image') {
      bubbleContent = `<img src="${m.imageData}" style="max-width:150px; max-height:200px; border-radius:6px; object-fit:contain; display:block;">`;
    } else if (m.type === 'text') {
      if (!m.text || m.text.trim() === '' || /^[\u200B-\u200D\uFEFF\uFFFD\u25A0\s]+$/.test(m.text)) {
        return '';
      }
      let textClass = '';
      if (m.cut === 'end') textClass = 'text-fade-right';
      if (m.cut === 'start') textClass = 'text-fade-left';
      
      let tagsHtml = '';
      if (m.emotion && state.settings.emotionEnabled !== false) {
        tagsHtml += `<span style="border:1px solid rgba(0,0,0,0.2); padding:0 4px; border-radius:4px; font-size:10px; margin-right:4px;">情绪</span><span style="font-weight:600; margin-right:10px;">${m.emotion}</span>`;
      }
      if (m.intent && state.settings.intentEnabled !== false) {
        tagsHtml += `<span style="border:1px solid rgba(0,0,0,0.2); padding:0 4px; border-radius:4px; font-size:10px; margin-right:4px;">意图</span><span style="font-weight:600;">${m.intent}</span>`;
      }

      let emotionHtml = '';
      if (tagsHtml) {
        emotionHtml = `<div style="margin-top:6px; padding-top:6px; border-top:1px solid rgba(0,0,0,0.06); display:flex; align-items:center; gap:6px; font-size:11px; color:rgba(0,0,0,0.5); flex-wrap:wrap;">
          ${tagsHtml}
        </div>`;
      }

      if (m.reaction) {
        emotionHtml += `<div style="margin-top:4px; font-size:10px; color:${subColor}; font-style:italic;">
          ${m.reaction.by} ${m.reaction.type === 'like' ? '赞' : '踩'}了此消息
        </div>`;
      }

      let filteredText = typeof japaneseFilter === 'function' ? japaneseFilter(m.text) : m.text;
      bubbleContent = `${advancedQuoteHtml}<div class="${textClass}">${filteredText}</div>${emotionHtml}`;
    }

    const sideClass = isUser ? 'bubble-user' : 'bubble-dream';
    let bubbleStyle = 'padding: 10px 14px; line-height: 1.4; display: inline-block; text-align: left; max-width: 100%; box-sizing: border-box; word-break: break-word;';
    
    if (isSticker) {
      bubbleStyle = 'padding: 0; background: transparent;';
    } else if (m.type === 'image') {
      bubbleStyle += `border-radius: 12px; padding: 4px;`;
      if (!hasCustomCSS) bubbleStyle += `background: ${isUser ? uBg : dBg};`;
    } else if (!hasCustomCSS) {
      bubbleStyle += `border-radius: 16px; background: ${isUser ? uBg : dBg}; color: ${fColor};`;
      if (!isUser) bubbleStyle += `box-shadow: 0 1px 3px rgba(0,0,0,0.05);`;
    }

    let quoteHtml = '';
    if (m.quote) {
      let quoteContent = `<span style="opacity:0.75;">${m.quote.senderName || ''}：</span>`;
      if (m.quote.type === 'sticker' && m.quote.stickerData) {
        quoteContent += `<img src="${m.quote.stickerData}" style="max-width: 40px; max-height: 40px; vertical-align: middle; border-radius: 4px; margin-left: 4px;">`;
      } else if (m.quote.type === 'image' && m.quote.imageData) {
        quoteContent += `<img src="${m.quote.imageData}" style="max-width: 40px; max-height: 40px; vertical-align: middle; border-radius: 4px; margin-left: 4px;">`;
      } else {
        quoteContent += `<span>${m.quote.text || ''}</span>`;
      }
      // 左边竖条改用 currentColor，自动跟随气泡文字/主题色，不再是死板的蓝色
      quoteHtml = `<div style="font-size: 12px; padding: 6px 8px; margin-bottom: 8px; background: rgba(128,128,128,0.18); border-left: 3px solid currentColor; border-radius: 4px; word-break: break-all; text-align: left; display: flex; align-items: center; color: inherit;">${quoteContent}</div>`;
    }

    if (!bubbleContent || (typeof bubbleContent === 'string' && bubbleContent.trim() === '')) {
       return ''; 
    }

    return `
      <div data-msg-index="${realIndex}" style="display: flex; margin-bottom: 16px; justify-content: ${isUser ? 'flex-end' : 'flex-start'}; align-items: flex-start; gap: 10px; width: 100%;">
        ${!isUser ? `<img src="${avatar}" style="width: 36px; height: 36px; border-radius: 50%; object-fit: cover; flex-shrink: 0;">` : ''}
        <div style="max-width: 75%; text-align: ${isUser ? 'right' : 'left'};">
          <div class="${isSticker ? '' : 'chat-bubble ' + sideClass + ' ' + bubbleClass}" style="${bubbleStyle}">
            ${quoteHtml}
            <span>${bubbleContent}</span>
          </div>
          <div style="display: block;">
            ${addedToCardHtml}
            ${statusHtml}
          </div>
        </div>
        ${isUser ? `<img src="${avatar}" style="width: 36px; height: 36px; border-radius: 50%; object-fit: cover; flex-shrink: 0;">` : ''}
      </div>
    `;
  }).join('');
  
  if (isAtBottom || limit === 50) {
    container.scrollTop = container.scrollHeight;
    setTimeout(() => { if(container) container.scrollTop = container.scrollHeight; }, 50);
    setTimeout(() => { if(container) container.scrollTop = container.scrollHeight; }, 200);
  } else {
    container.scrollTop = oldScrollTop + (container.scrollHeight - oldScrollHeight);
  }

  container.onscroll = null;
  container.onscroll = function() {
    if (container.scrollTop < 10 && msgs.length > limit) {
      window._chatRenderLimit += 50;
      renderChatMessages();
    }
  };

  attachLongPress();
}

function sendChatMsg() {
  const input = document.getElementById('chatInput');
  const text = input.value.trim();
  if (!text || !state.currentChatId) return;
  
  if (!state.chatSessions[state.currentChatId]) state.chatSessions[state.currentChatId] = [];
  
  if (window._replyTimers) {
    window._replyTimers.forEach(clearTimeout);
    window._replyTimers = [];
  }
  isDreamReplying = false;

  let newMsg = { from: 'user', type: 'text', text: text, time: Date.now(), status: 'unread' };
  if (window.quoteData) { newMsg.quote = window.quoteData; clearQuote(); }

  state.chatSessions[state.currentChatId].push(newMsg);
  
  if (!state.lastActivityAt) state.lastActivityAt = {};
  state.lastActivityAt[state.currentChatId] = Date.now();

  input.value = '';
  saveState();
  renderChatMessages();
  triggerDreamReply();
}

// ================= 4. 完整版字卡功能 =================
let currentCardOwner = 'all'; // 默认显示通用字卡

function switchCardOwner(val) {
  currentCardOwner = val;
  renderCards();
}

function renderCards() {
  var container = document.getElementById('wordCardsContainer');
  var ownerSelect = document.getElementById('cardOwnerSelect');
  if (!container) return;

  if (ownerSelect) {
    var html = '<option value="all">通用（所有梦角）</option>';
    state.dreams.forEach(function(d) {
      html += '<option value="' + d.id + '">' + d.name + ' 专属</option>';
    });
    // 👇 核心新增：给每个梦角加一个专属的“主动添加”库
    state.dreams.forEach(function(d) {
      html += '<option value="dream_added_' + d.id + '">' + d.name + ' 主动添加</option>';
    });
    
    ownerSelect.innerHTML = html;
    ownerSelect.value = currentCardOwner;
  }

  // 👇 核心处理：如果当前选中的是“主动添加”库
  if (currentCardOwner.startsWith('dream_added_')) {
    var dId = currentCardOwner.replace('dream_added_', '');
    var addedCards = state.cards.filter(function(c) {
      return c.dreamId === dId && c.addedByDream;
    });
    
    var searchTerm = (document.getElementById('cardSearchInput').value || '').trim();
    if (searchTerm) {
      addedCards = addedCards.filter(c => c.text && c.text.indexOf(searchTerm) > -1);
    }

    var bodyHtml = '';
    if (addedCards.length === 0) {
      bodyHtml = '<div class="card-empty">梦角还没有主动添加过字卡哦</div>';
    } else {
      bodyHtml = '<div class="card-count">共 ' + addedCards.length + ' 条</div><div class="card-list">';
      addedCards.forEach(function(c) { 
        // 复用之前的单张字卡渲染，带[梦角添加]标签，支持编辑删除屏蔽
        bodyHtml += renderSingleCardHtml(c); 
      });
      bodyHtml += '</div>';
    }
    container.innerHTML = bodyHtml;
    return; // 处理完主动添加库直接退出，不走下面的分类渲染
  }

  // ===== 下面是原有的通用和专属渲染逻辑 =====
  var filteredCards = state.cards.filter(function(c) {
    return (c.dreamId || 'all') === currentCardOwner;
  });
  var filteredCats = state.categories.filter(function(c) {
    return (c.dreamId || 'all') === currentCardOwner;
  });

  var searchTerm = (document.getElementById('cardSearchInput').value || '').trim();
  var bodyHtml = '';

  if (searchTerm) {
    var matched = filteredCards.filter(function(c) {
      return c.text && c.text.indexOf(searchTerm) > -1;
    });
    if (matched.length === 0) {
      bodyHtml = '<div class="card-empty">没有找到包含「' + searchTerm + '」的字卡</div>';
    } else {
      bodyHtml = '<div class="card-count">找到 ' + matched.length + ' 条</div><div class="card-list">';
      matched.forEach(function(c) { bodyHtml += renderSingleCardHtml(c); });
      bodyHtml += '</div>';
    }
  } else {
    var groupsHtml = '';
    filteredCats.forEach(function(cat) {
      var cards = filteredCards.filter(function(c) { return c.cat === cat.id; });
      var catBlocked = cat.blocked || false;
      var collapsed = cat.collapsed || false;

      var cardsHtml = '';
      if (cards.length === 0) {
        cardsHtml = '<div class="card-empty-inline">暂无字卡</div>';
      } else {
        cardsHtml = '<div class="card-list">';
        cards.forEach(function(c) { cardsHtml += renderSingleCardHtml(c); });
        cardsHtml += '</div>';
      }

      groupsHtml += '<div class="category-group' + (catBlocked ? ' blocked' : '') + '">';
      groupsHtml += '<div class="category-header" style="display:flex; justify-content:space-between; align-items:center; padding:10px 14px;">';
      
      groupsHtml += '<div onclick="toggleCategory(\'' + cat.id + '\')" style="flex:1; cursor:pointer; display:flex; align-items:center; padding:4px 0;">';
      groupsHtml += '<span class="cat-name">' + cat.name + '（' + cards.length + '）</span>';
      groupsHtml += '</div>';

      groupsHtml += '<div class="cat-actions" style="display:flex; align-items:center; gap:12px;">';
      groupsHtml += '<span class="cat-action" onclick="toggleBlockCategory(\'' + cat.id + '\')" title="屏蔽本组">' + (catBlocked ? '🔇' : '🔊') + '</span>';
      groupsHtml += '<span class="cat-action" onclick="deleteCategory(\'' + cat.id + '\')" title="删除本组">🗑</span>';
      groupsHtml += '<span class="cat-toggle' + (collapsed ? ' collapsed' : '') + '" onclick="toggleCategory(\'' + cat.id + '\')" style="cursor:pointer; font-size:12px; padding:4px;">▼</span>'; 
      groupsHtml += '</div></div>';

      groupsHtml += '<div class="category-body' + (collapsed ? ' hidden' : '') + '">' + cardsHtml + '</div></div>'; 
    }); 

    if (filteredCats.length === 0) {
      groupsHtml = '<div class="card-empty">还没有分类，请点击上方「+ 分类」</div>';
    }
    bodyHtml = groupsHtml;
  }

  container.innerHTML = bodyHtml;
}

function renderSingleCardHtml(c) {
  var blocked = c.blocked || false;
  var html = '<div class="card-item' + (blocked ? ' blocked' : '') + '">';
  html += '<div class="card-item-text">' + (c.text || '') + (c.addedByDream ? '<span style="font-size:10px; color:#ff9500; margin-left:6px; background:rgba(255,149,0,0.1); padding:1px 4px; border-radius:4px;">梦角添加</span>' : '') + '</div>';
  html += '<div class="card-item-actions">';
  html += '<span onclick="toggleBlockCard(\'' + c.id + '\')" title="' + (blocked ? '取消屏蔽' : '屏蔽') + '">' + (blocked ? '🔇' : '🔊') + '</span>';
  html += '<span onclick="editCard(\'' + c.id + '\')" title="编辑">✎</span>';
  html += '<span onclick="deleteCard(\'' + c.id + '\')" title="删除">🗑️</span>';
  html += '</div></div>';
  return html;
}

function onCardSearch(val) {
  renderCards();
}

function toggleCategory(catId) {
  const cat = state.categories.find(c => c.id === catId);
  if (cat) {
    cat.collapsed = !cat.collapsed;
    saveState();
    renderCards();
  }
}

function addCategory() {
  const name = prompt('输入分类名称：');
  if (!name || name.trim() === '') return;
  const id = 'cat_' + Date.now() + '_' + Math.random().toString(36).slice(2,6);
  state.categories.push({ id, name: name.trim(), collapsed: false, dreamId: currentCardOwner || 'all' });
  saveState();
  renderCards();
  showToast('分类已添加');
}

function deleteCategory(catId) {
  if (!confirm('删除此分类及其所有字卡？此操作不可恢复！')) return;
  state.cards = state.cards.filter(c => c.cat !== catId);
  state.categories = state.categories.filter(c => c.id !== catId);
  if (state.categories.length === 0) {
    state.categories.push({ id: 'default', name: '默认', collapsed: false });
  }
  saveState();
  renderCards();
  showToast('分类已删除');
}

function toggleBlockCategory(catId) {
  var cat = state.categories.find(x => x.id === catId);
  if (!cat) return;
  cat.blocked = !cat.blocked;
  saveState();
  renderCards();
  showToast(cat.blocked ? '已屏蔽此分组' : '已启用此分组');
}

function toggleBlockCard(cardId) {
  var c = state.cards.find(x => x.id === cardId);
  if (!c) return;
  c.blocked = !c.blocked;
  saveState();
  renderCards();
  showToast(c.blocked ? '已屏蔽' : '已启用');
}

function editCard(cardId) {
  var card = state.cards.find(x => x.id === cardId);
  if (!card) return;
  var newText = prompt('编辑字卡内容：', card.text);
  if (newText !== null && newText.trim() !== '') {
    card.text = newText.trim();
    saveState();
    renderCards();
    showToast('字卡已更新');
  }
}

function deleteCard(cardId) {
  state.cards = state.cards.filter(c => c.id !== cardId);
  saveState();
  renderCards();
}

function dedupeCards() {
  var seen = {};
  var dupes = [];
  state.cards.forEach(function(c) {
    if ((c.dreamId || 'all') !== currentCardOwner) return;
    var key = (c.text || '').trim();
    if (!key) return;
    if (seen[key] !== undefined) dupes.push(c.id);
    else seen[key] = c.id;
  });

  if (dupes.length === 0) return alert('当前归属下没有发现重复的字卡 ✓');
  if (!confirm('在当前归属下发现 ' + dupes.length + ' 条重复字卡，是否删除？\n\n（不会影响其他梦角的字卡）')) return;
  
  state.cards = state.cards.filter(function(c) { return dupes.indexOf(c.id) === -1; });
  saveState();
  renderCards();
  showToast('已删除 ' + dupes.length + ' 条重复字卡');
}

// 弹窗逻辑
window._addCardTab = 'single';

function openAddCardModal() {
  var sel = document.getElementById('addCardCatSelect');
  if (!sel) return;
  
  var filteredCats = state.categories.filter(c => (c.dreamId || 'all') === currentCardOwner);
  if (filteredCats.length === 0) {
    var newCatId = 'cat_' + Date.now();
    state.categories.push({ id: newCatId, name: '默认', collapsed: false, dreamId: currentCardOwner });
    saveState();
    filteredCats = state.categories.filter(c => c.id === newCatId);
  }

  sel.innerHTML = filteredCats.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
  document.getElementById('addCardTextInput').value = '';
  document.getElementById('addCardBatchInput').value = '';
  switchAddCardTab('single');
  document.getElementById('addCardModal').style.display = 'flex';
}

function switchAddCardTab(tab) {
  window._addCardTab = tab;
  var single = document.getElementById('addCardTabSingle');
  var batch = document.getElementById('addCardTabBatch');
  var textInp = document.getElementById('addCardTextInput');
  var batchInp = document.getElementById('addCardBatchInput');
  if (tab === 'single') {
    single.style.background = '#007aff'; single.style.color = '#fff';
    batch.style.background = '#f0f0f5'; batch.style.color = '#555';
    textInp.style.display = 'block'; batchInp.style.display = 'none';
    textInp.focus();
  } else {
    batch.style.background = '#007aff'; batch.style.color = '#fff';
    single.style.background = '#f0f0f5'; single.style.color = '#555';
    textInp.style.display = 'none'; batchInp.style.display = 'block';
    batchInp.focus();
  }
}

function closeAddCardModal() {
  document.getElementById('addCardModal').style.display = 'none';
}

function confirmAddCard() {
  var catId = document.getElementById('addCardCatSelect').value;
  var tab = window._addCardTab || 'single';

  if (tab === 'single') {
    var text = (document.getElementById('addCardTextInput').value || '').trim();
    if (!text) { showToast('请输入字卡内容'); return; }
    var exists = state.cards.some(c => (c.dreamId || 'all') === currentCardOwner && (c.text || '').trim() === text);
    if (exists) { showToast('该字卡在当前归属下已存在'); return; }
    state.cards.push({ id: 'card_' + Date.now(), text: text, cat: catId, dreamId: currentCardOwner });
    saveState(); renderCards(); closeAddCardModal(); showToast('已添加');
  } else {
    var raw = document.getElementById('addCardBatchInput').value || '';
    var lines = raw.split('\n').map(s => s.trim()).filter(s => s);
    if (lines.length === 0) { showToast('请输入字卡'); return; }
    var existing = {}; state.cards.forEach(c => { if ((c.dreamId || 'all') === currentCardOwner) existing[(c.text || '').trim()] = true; });
    var added = 0, skipped = 0;
    lines.forEach(line => {
      if (existing[line]) { skipped++; return; }
      state.cards.push({ id: 'card_' + Date.now() + Math.random().toString(36).slice(2,6), text: line, cat: catId, dreamId: currentCardOwner });
      existing[line] = true; added++;
    });
    saveState(); renderCards(); closeAddCardModal();
    showToast(skipped > 0 ? `已添加 ${added} 条，跳过 ${skipped} 条重复` : `已添加 ${added} 条`);
  }
}

// 导入导出逻辑 (简略版，原版太长，保证能用)
function exportCards() {
  var groups = state.categories.filter(cat => (cat.dreamId || 'all') === currentCardOwner).map(cat => {
    var items = state.cards.filter(c => c.cat === cat.id && (c.dreamId || 'all') === currentCardOwner).map(c => c.text);
    return { name: cat.name, items: items };
  });
  var data = { customReplyGroups: groups, exportAt: new Date().toISOString() };
  var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `字卡_${currentCardOwner === 'all' ? '通用' : '专属'}.json`;
  a.click();
  showToast('已导出');
}

function handleImportCards(e) {
  var file = e.target.files[0];
  if (!file) return;
  var reader = new FileReader();
  reader.onload = function(ev) {
    try {
      var data = JSON.parse(ev.target.result);
      var groups = data.customReplyGroups || [];
      if(!groups.length) return showToast('没有找到有效字卡数据');
      
      var defaultCat = state.categories.find(c => (c.dreamId||'all') === currentCardOwner);
      if(!defaultCat) {
        defaultCat = { id: 'cat_'+Date.now(), name:'默认', dreamId: currentCardOwner };
        state.categories.push(defaultCat);
      }

      var added = 0;
      groups.forEach(g => {
        var targetCat = state.categories.find(c => c.name === g.name && (c.dreamId||'all') === currentCardOwner);
        if(!targetCat) {
          targetCat = { id: 'cat_'+Date.now()+Math.random(), name: g.name, dreamId: currentCardOwner };
          state.categories.push(targetCat);
        }
        g.items.forEach(txt => {
          if(txt && !state.cards.some(c => c.text === txt && (c.dreamId||'all') === currentCardOwner)) {
            state.cards.push({ id: 'card_'+Date.now()+Math.random(), text: txt, cat: targetCat.id, dreamId: currentCardOwner });
            added++;
          }
        });
      });
      saveState(); renderCards();
      showToast(`成功导入 ${added} 张字卡`);
    } catch(err) { showToast('解析失败，请确认是有效 JSON'); }
  };
  reader.readAsText(file);
  e.target.value = '';
}

// ================= 5. 完整版表情包（原版一比一复刻） =================
function renderStickers() {
  const container = document.getElementById('stickerContainer');
  if (!container) return;
  
  var html = '';

  state.stickerGroups.forEach(function(g, idx) {
    // 给老数据补齐缺失的 ID
    if (!g.id) { g.id = 'sg_' + Date.now() + '_' + idx; saveState(); }
    
    var count = (g.items || []).length;
    var collapsed = g.collapsed || false;

    html += '<div class="sticker-group-card" style="background:var(--card);border-radius:14px;padding:14px 16px;margin-bottom:12px;box-shadow:0 2px 10px rgba(0,0,0,0.05);">';
    html += '<div style="display:flex;justify-content:space-between;align-items:center;">';
    
    // 左侧：折叠区域
    html += '<div onclick="toggleStickerGroupCollapse(\'' + g.id + '\')" style="flex:1;display:flex;align-items:center;gap:6px;cursor:pointer;padding:4px 0;">';
    html += '<span style="font-size:12px;color:var(--gray);transition:transform 0.2s;display:inline-block;' + (collapsed ? 'transform:rotate(-90deg);' : '') + '">▼</span>';
    html += '<span style="font-size:15px;font-weight:600;color:var(--text);">' + g.name + '（' + count + '）</span>';
    html += '</div>';
    
    // 右侧：操作按钮
    html += '<div style="display:flex;gap:2px;align-items:center;">';
    html += '<span onclick="renameStickerGroup(\'' + g.id + '\')" style="cursor:pointer;font-size:14px;padding:6px;">✎</span>';
    html += '<span onclick="moveStickerGroup(\'' + g.id + '\',-1)" style="cursor:pointer;font-size:14px;padding:6px;">↑</span>';
    html += '<span onclick="moveStickerGroup(\'' + g.id + '\',1)" style="cursor:pointer;font-size:14px;padding:6px;">↓</span>';
    html += '<span onclick="deleteStickerGroup(\'' + g.id + '\')" style="cursor:pointer;font-size:14px;padding:6px;">🗑</span>';
    html += '</div>';
    html += '</div>';

    if (!collapsed) {
      html += '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;margin-bottom:10px;">';
      (g.items || []).forEach(function(item, itemIdx) {
        html += '<div style="position:relative;width:60px;height:60px;flex-shrink:0;">';
        html += '<img src="' + item + '" style="width:60px;height:60px;max-width:60px;max-height:60px;border-radius:8px;object-fit:contain;display:block;background:#f0f0f5;">';
        html += '<span onclick="deleteStickerFromGroup(\'' + g.id + '\',' + itemIdx + ')" style="position:absolute;top:-6px;right:-6px;width:20px;height:20px;border-radius:50%;background:var(--red);color:#fff;font-size:14px;text-align:center;line-height:20px;cursor:pointer;z-index:10;">×</span>';
        html += '</div>';
      });
      html += '</div>';

      // 添加按钮，直接调用 triggerAddSticker
      html += '<button onclick="triggerAddSticker(\'' + g.id + '\')" style="padding:8px 14px;border:1px dashed var(--border);border-radius:10px;background:transparent;color:var(--blue);font-size:13px;cursor:pointer;">+ 添加表情包（最多 20 个）</button>';
    }

    html += '</div>';
  });

  if (state.stickerGroups.length === 0) {
    html = '<div style="text-align:center;color:var(--gray);padding:40px;">还没有分组，点右上角 + 新建</div>';
  }

  container.innerHTML = html;
}

// ===== 以下是所有配套函数，直接贴在下面 =====

function triggerAddSticker(groupId) {
  var input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.multiple = true;
  input.onchange = function(e) {
    var files = e.target.files;
    if (!files || files.length === 0) return;
    
    var g = state.stickerGroups.find(function(x) { return x.id === groupId; });
    if (!g) return;
    
    var totalFiles = Math.min(files.length, 20);
    showToast('正在处理 ' + totalFiles + ' 张图片...');
    
    var promises = [];
    for (var i = 0; i < totalFiles; i++) {
      promises.push(compressSticker(files[i]));
    }
    
    Promise.all(promises).then(function(results) {
      g.items = (g.items || []).concat(results);
      saveState();
      renderStickers();
      showToast('成功添加 ' + results.length + ' 个表情包');
    });
  };
  input.click();
}

function addStickerGroup() {
  var name = prompt('新分组名称：');
  if (!name || !name.trim()) return;
  var id = 'sg_' + Date.now();
  state.stickerGroups.push({ id: id, name: name.trim(), items: [], collapsed: false });
  saveState();
  renderStickers();
  showToast('分组已添加');
}

function toggleStickerGroupCollapse(groupId) {
  var g = state.stickerGroups.find(function(x) { return x.id === groupId; });
  if (!g) return;
  g.collapsed = !g.collapsed;
  saveState();
  renderStickers();
}

function renameStickerGroup(groupId) {
  var g = state.stickerGroups.find(function(x) { return x.id === groupId; });
  if (!g) return;
  var name = prompt('修改分组名称：', g.name);
  if (name === null) return;
  if (!name.trim()) return;
  g.name = name.trim();
  saveState();
  renderStickers();
  showToast('已修改');
}

function moveStickerGroup(groupId, dir) {
  var idx = state.stickerGroups.findIndex(function(x) { return x.id === groupId; });
  if (idx < 0) return;
  var target = idx + dir;
  if (target < 0 || target >= state.stickerGroups.length) return;
  var tmp = state.stickerGroups[idx];
  state.stickerGroups[idx] = state.stickerGroups[target];
  state.stickerGroups[target] = tmp;
  saveState();
  renderStickers();
}

function deleteStickerGroup(groupId) {
  var g = state.stickerGroups.find(function(x) { return x.id === groupId; });
  if (!g) return;
  if (!confirm('确定删除「' + g.name + '」分组吗？\n\n组内 ' + (g.items || []).length + ' 个表情包会一起删除，不可恢复！')) return;
  state.stickerGroups = state.stickerGroups.filter(function(x) { return x.id !== groupId; });
  if (state.stickerGroups.length === 0) {
    state.stickerGroups.push({ id: 'default', name: '默认', items: [], collapsed: false });
  }
  saveState();
  renderStickers();
  showToast('分组已删除');
}

function deleteStickerFromGroup(groupId, itemIdx) {
  var g = state.stickerGroups.find(function(x) { return x.id === groupId; });
  if (!g) return;
  g.items.splice(itemIdx, 1);
  saveState();
  renderStickers();
  showToast('已删除');
}

// 图片压缩函数
function compressSticker(file) {
  return new Promise(function(resolve, reject) {
    var reader = new FileReader();
    reader.onload = function(ev) {
      // 如果是 GIF，直接使用原图，不走 Canvas 压缩，保留动图效果
      if (file.type === 'image/gif') {
        resolve(ev.target.result);
        return;
      }
      
      var img = new Image();
      img.onload = function() {
        var canvas = document.createElement('canvas');
        var MAX_SIZE = 400;
        var width = img.width, height = img.height;
        if (width > height) {
          if (width > MAX_SIZE) { height *= MAX_SIZE / width; width = MAX_SIZE; }
        } else {
          if (height > MAX_SIZE) { width *= MAX_SIZE / height; height = MAX_SIZE; }
        }
        canvas.width = width;
        canvas.height = height;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = function() { reject(new Error('图片加载失败')); };
      img.src = ev.target.result;
    };
    reader.onerror = function() { reject(new Error('读取失败')); };
    reader.readAsDataURL(file);
  });
}

// ================= Toast 提示 =================
function showToast(msg) {
  const toastEl = document.getElementById('toast');
  if (!toastEl) return console.log(msg);
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  if(window._toastTimer) clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2000);
}

// ================= 底部面板统一管理 =================
function closeAllBottomPanels() {
  const actionPanel = document.getElementById('actionMenuPanel');
  const stickerPanel = document.getElementById('chatStickerPanel');
  const pokePanel = document.getElementById('pokePanel');
  
  if (actionPanel) actionPanel.style.display = 'none';
  if (stickerPanel) stickerPanel.style.display = 'none';
  if (pokePanel) pokePanel.style.display = 'none';
}

function toggleActionMenu() {
  const actionPanel = document.getElementById('actionMenuPanel');
  if (!actionPanel) return;
  
  const isCurrentlyOpen = actionPanel.style.display === 'block';
  
  closeAllBottomPanels(); // 先把所有的面板全部关掉
  
  // 如果刚才它是关着的，现在就打开它；如果刚才开着，现在就保持关闭
  if (!isCurrentlyOpen) {
    actionPanel.style.display = 'block';
  }
}

function openChatStickerPanel() {
  closeAllBottomPanels(); // 关闭其他面板
  const panel = document.getElementById('chatStickerPanel');
  if (panel) panel.style.display = 'flex';
  
  if (state.stickerGroups.length > 0) {
    currentChatStickerGroupId = state.stickerGroups[0].id;
  }
  renderChatStickerPanel();
}

function openPokePanel() {
  closeAllBottomPanels(); // 关闭其他面板
  const panel = document.getElementById('pokePanel');
  if (panel) panel.style.display = 'block';
  renderPokes();
}

// 切换页面时自动收起所有面板
const originalNavigateTo = navigateTo;
navigateTo = function(pageId) {
  closeAllBottomPanels();
  originalNavigateTo(pageId);
};

// ================= 聊天页表情包面板逻辑 =================
let currentChatStickerGroupId = null;
let isChatStickerEditing = false;

function openChatStickerPanel() {
  // 1. 强制隐藏九宫格面板
  const actionPanel = document.getElementById('actionMenuPanel');
  if (actionPanel) actionPanel.style.display = 'none';
  
  // 2. 显示表情包面板
  const panel = document.getElementById('chatStickerPanel');
  panel.style.display = 'flex';
  
  // 3. 默认选中第一个分组
  if (state.stickerGroups.length > 0) {
    currentChatStickerGroupId = state.stickerGroups[0].id;
  }
  
  renderChatStickerPanel();
}

function closeChatStickerPanel() {
  document.getElementById('chatStickerPanel').style.display = 'none';
  isChatStickerEditing = false; // 关闭时重置编辑状态
  updateChatStickerEditBtn();
}

function toggleChatStickerEditMode() {
  isChatStickerEditing = !isChatStickerEditing;
  updateChatStickerEditBtn();
  renderChatStickerPanel();
}

function updateChatStickerEditBtn() {
  const btn = document.getElementById('chatStickerEditBtn');
  if (!btn) return;
  if (isChatStickerEditing) {
    btn.textContent = '完成';
    btn.style.color = 'var(--red)';
  } else {
    btn.textContent = '编辑';
    btn.style.color = 'var(--blue)';
  }
}

function renderChatStickerPanel() {
  const tabsEl = document.getElementById('chatStickerTabs');
  const gridEl = document.getElementById('chatStickerGrid');
  if (!tabsEl || !gridEl) return;

  // 1. 渲染顶部分组 Tab
  let tabsHtml = '';
  state.stickerGroups.forEach(g => {
    const isActive = g.id === currentChatStickerGroupId;
    // 使用原版一样的样式风格
    tabsHtml += `<span onclick="switchChatStickerGroup('${g.id}')" style="flex-shrink:0; padding:6px 14px; border-radius:16px; font-size:13px; cursor:pointer; background:${isActive ? 'var(--blue)' : '#fff'}; color:${isActive ? '#fff' : '#333'}; white-space:nowrap; box-shadow:0 1px 4px rgba(0,0,0,0.05);">${g.name}</span>`;
  });
  tabsEl.innerHTML = tabsHtml;

  // 2. 渲染下方表情网格
  const currentGroup = state.stickerGroups.find(g => g.id === currentChatStickerGroupId);
  if (!currentGroup) {
    gridEl.innerHTML = '<div style="width:100%; text-align:center; color:#999; font-size:13px; padding-top:40px;">暂无分组</div>';
    return;
  }

  if (!currentGroup.items || currentGroup.items.length === 0) {
    gridEl.innerHTML = '<div style="width:100%; text-align:center; color:#999; font-size:13px; padding-top:40px;">这个分组还没有表情包<br><span style="font-size:11px;">去主屏幕的「表情包」图标里添加</span></div>';
    return;
  }

  gridEl.innerHTML = currentGroup.items.map((item, index) => {
    if (isChatStickerEditing) {
      // 编辑模式：带删除红叉
      return `<div style="position:relative; width:60px; height:60px; flex-shrink:0;">
        <img src="${item}" style="width:100%; height:100%; object-fit:contain; opacity:0.5; border-radius:6px;">
        <span onclick="deleteChatSticker('${currentGroup.id}', ${index})" style="position:absolute; top:-6px; right:-6px; width:20px; height:20px; border-radius:50%; background:var(--red); color:#fff; font-size:14px; text-align:center; line-height:20px; cursor:pointer; z-index:10;">×</span>
      </div>`;
    } else {
      // 正常模式：点击发送
      return `<div style="width:60px; height:60px; flex-shrink:0; cursor:pointer;" onclick="sendStickerToChat('${item}')">
        <img src="${item}" style="width:100%; height:100%; object-fit:contain; border-radius:6px;">
      </div>`;
    }
  }).join('');
}

function switchChatStickerGroup(groupId) {
  currentChatStickerGroupId = groupId;
  isChatStickerEditing = false;
  updateChatStickerEditBtn();
  renderChatStickerPanel();
}

function deleteChatSticker(groupId, index) {
  if (!confirm('确定要删除这个表情吗？')) return;
  const g = state.stickerGroups.find(x => x.id === groupId);
  if (g && g.items) {
    g.items.splice(index, 1);
    saveState();
    renderChatStickerPanel();
  }
}

function sendStickerToChat(stickerData) {
  if (!state.currentChatId) return;
  if (!state.chatSessions[state.currentChatId]) state.chatSessions[state.currentChatId] = [];
  
  // 加 status
  state.chatSessions[state.currentChatId].push({ 
    from: 'user', type: 'sticker', stickerData: stickerData, time: Date.now(), status: 'unread'
  });
    if (!state.lastActivityAt) state.lastActivityAt = {};
  state.lastActivityAt[state.currentChatId] = Date.now();
  saveState();
  renderChatMessages();
  closeChatStickerPanel();

  triggerDreamReply();
}

// ================= 全新连发回复引擎（修复版） =================
window._replyTimers = [];
let isDreamReplying = false;

function triggerDreamReply() {
  if (!state.currentChatId) return;

  if (isDreamReplying) {
    window._replyTimers.forEach(clearTimeout);
    window._replyTimers = [];
    isDreamReplying = false;
  }
  isDreamReplying = true;

  // 👇 核心修复：先把所有变量定义好，再去用！
  const s = state.settings || {};
  const typingEl = document.getElementById('typingIndicator');
  const typingNameEl = document.getElementById('typingName');
  const chatIdAtSend = state.currentChatId;
  const dream = state.dreams.find(x => x.id === chatIdAtSend);
  const dreamName = dream ? dream.name : '梦';
  const msgs = state.chatSessions[chatIdAtSend] || [];

  // 1. 偷偷收藏
  if (Math.random() < 0.03) {
    const userMsgs = msgs.filter(m => m.from === 'user' && (m.type === 'text' || m.type === 'sticker' || m.type === 'image'));
    if (userMsgs.length > 0) {
      const targetMsg = userMsgs[userMsgs.length - 1];
      if (!state.favorites) state.favorites = [];
      const isExist = state.favorites.some(f => f.text === targetMsg.text && f.favBy === dreamName);
      
      if (!isExist) {
        state.favorites.push({
          id: 'fav_' + Date.now(),
          text: targetMsg.type === 'text' ? targetMsg.text : (targetMsg.type === 'sticker' ? '[表情]' : '[图片]'),
          senderName: state.profile.name || '我',
          favBy: dreamName,
          time: Date.now()
        });
        saveState();
        setTimeout(() => {
          if (state.currentChatId === chatIdAtSend) {
            msgs.push({ from: 'system', type: 'text', text: `「${dreamName}」悄悄收藏了你的消息`, time: Date.now() });
            saveState();
            renderChatMessages();
          }
        }, 3000);
      }
    }
  }

    // 👇 梦角主动将用户的话添加至字卡库（15%概率）
  const lastUserTextMsg = msgs.filter(m => m.from === 'user' && m.type === 'text').pop();
  if (lastUserTextMsg && lastUserTextMsg.text && lastUserTextMsg.text.length > 1 && lastUserTextMsg.text.length < 50) {
    if (Math.random() < 0.15 && !lastUserTextMsg.addedToCard) {
      const txt = lastUserTextMsg.text.trim();
      // 检查是否已经存在该字卡
      const exists = state.cards.some(c => c.text === txt && (c.dreamId || 'all') === chatIdAtSend);
      if (!exists) {
        // 加入到对应梦角的专属分类里（如果没有专属分类，就默认加到通用）
                state.cards.push({
          id: 'card_' + Date.now(),
          text: txt,
          cat: 'dream_added', // 虚拟分类，不走普通分组
          dreamId: chatIdAtSend,
          addedByDream: true // 标记是梦角添加的
        });
        lastUserTextMsg.addedToCard = true; // 给用户那条消息打上标记
        saveState();
        // 稍微刷新一下界面
        setTimeout(() => {
          if (state.currentChatId === chatIdAtSend) renderChatMessages();
        }, 1000);
      }
    }
  }

  // 2. 标记已读
  let hasUnread = false;
  msgs.forEach(m => { if (m.from === 'user' && m.status === 'unread') { m.status = 'read'; hasUnread = true; } });
  if (hasUnread) { saveState(); renderChatMessages(); }

  // 3. 已读不回
  const cs = (state.chatSettingsMap || {})[chatIdAtSend] || {};
  if (cs.readNoReply && Math.random() < 0.03) {
    if (typingNameEl) typingNameEl.textContent = dreamName;
    if (typingEl) typingEl.style.display = 'flex';
    const fakeTyping = setTimeout(() => {
      if (typingEl) typingEl.style.display = 'none';
      isDreamReplying = false;
    }, 1800 + Math.random() * 1800);
    window._replyTimers.push(fakeTyping);
    return;
  }

  const minS = s.replyMinSec != null ? s.replyMinSec : 3;
  const maxS = s.replyMaxSec != null ? s.replyMaxSec : 7;
  const rnd = Math.random();
  const replyCount = rnd < 0.6 ? 1 : (rnd < 0.9 ? 2 : 3);

  function sendNextMessage(index) {
    if (state.currentChatId !== chatIdAtSend || !isDreamReplying) {
      isDreamReplying = false;
      if (typingEl) typingEl.style.display = 'none';
      return;
    }

    if (typingNameEl) typingNameEl.textContent = dreamName;
    if (typingEl) typingEl.style.display = 'flex';

    const delayMs = (minS + Math.random() * (maxS - minS)) * 1000;

    const waitTimer = setTimeout(() => {
      if (state.currentChatId !== chatIdAtSend || !isDreamReplying) {
        isDreamReplying = false;
        if (typingEl) typingEl.style.display = 'none';
        return;
      }

      if (typingEl) typingEl.style.display = 'none';
      generateAndSendMessage(chatIdAtSend, index === 0);

      if (index + 1 < replyCount) {
        const nextTimer = setTimeout(() => {
          if (state.currentChatId === chatIdAtSend && isDreamReplying) {
            sendNextMessage(index + 1);
          }
        }, 500 + Math.random() * 900);
        window._replyTimers.push(nextTimer);
      } else {
        isDreamReplying = false;
      }
    }, delayMs);
    window._replyTimers.push(waitTimer);
  }

  sendNextMessage(0);
}

function generateAndSendMessage(chatId, isFirst) {
  const s = state.settings || {};
  const msgs = state.chatSessions[chatId] || [];
  const userMsgs = msgs.filter(m => m.from === 'user').slice(-5);

  const usableCards = getUsableCards(chatId);

  let allStickers = [];
  state.stickerGroups.forEach(g => { if (g.items) allStickers = allStickers.concat(g.items); });

  const canSendSticker = allStickers.length > 0;
  const canSendCard = usableCards.length > 0;

  let sendType = 'text';
  const userGifts = getGiftItems();
  const hasGifts = userGifts && userGifts.length > 0; 
  const hasCards = usableCards.length > 0;

  const rollSpecial = Math.random();
  
  if (rollSpecial < 0.03 && hasCards) {
    sendType = 'dream_redpacket'; 
  } else if (rollSpecial < 0.05 && hasGifts) {
    sendType = 'dream_gift';      
  } else if (state.pokes && state.pokes.length > 0 && Math.random() < 0.1) {
    sendType = 'poke';
  } else {
    if (canSendSticker && canSendCard) sendType = Math.random() < 0.2 ? 'sticker' : 'text';
    else if (canSendSticker) sendType = 'sticker';
    else if (canSendCard) sendType = 'text';
  }

  let newMsg = { from: 'dream', time: Date.now() };

  if (sendType === 'dream_redpacket') {
    newMsg.type = sendType;
    newMsg.packetId = 'pkt_' + Date.now() + Math.floor(Math.random()*1000);
    newMsg.claimed = false;
    
    const amounts = [5.20, 13.14, 52.0, 6.66, 8.88, 99.99,1314,520,888,487,5200];
    newMsg.amount = amounts[Math.floor(Math.random() * amounts.length)];
    newMsg.message = usableCards[Math.floor(Math.random() * usableCards.length)].text; 
    
  } else if (sendType === 'dream_gift') {
    newMsg.type = sendType;
    newMsg.packetId = 'pkt_' + Date.now() + Math.floor(Math.random()*1000);
    newMsg.claimed = false;
    
    const pickedGift = userGifts[Math.floor(Math.random() * userGifts.length)];
    newMsg.giftName = pickedGift.name;
    newMsg.count = Math.floor(Math.random() * 5) + 1; 
    newMsg.amount = pickedGift.price * newMsg.count;
    
  } else if (sendType === 'poke') {
    const dream = state.dreams.find(x => x.id === chatId);
    const pokeText = state.pokes[Math.floor(Math.random() * state.pokes.length)];
    newMsg.type = 'poke';
    newMsg.text = pokeText;
    newMsg.senderName = dream ? dream.name : '梦角';
    
  } else if (sendType === 'sticker') {
    newMsg.type = 'sticker';
    newMsg.stickerData = allStickers[Math.floor(Math.random() * allStickers.length)];
    
  } else {
    newMsg.type = 'text';
    let rawText = '';

    if (canSendCard && s.cardJoinEnabled) {
      const minN = Math.max(1, Math.min(7, s.cardJoinMin || 1));
      const maxN = Math.max(minN, Math.min(7, s.cardJoinMax || 3));
      let count = minN + Math.floor(Math.random() * (maxN - minN + 1));
      let shuffled = [...usableCards].sort(() => Math.random() - 0.5);
      let picked = shuffled.slice(0, Math.min(count, shuffled.length));
      rawText = picked.map(c => c.text).join('，');
    } else {
      rawText = canSendCard ? usableCards[Math.floor(Math.random() * usableCards.length)].text : '……';
    }

    if (s.cutEnabled !== false && rawText.length > 2 && Math.random() < 0.3) {
      let pureChars = Array.from(rawText.replace(/[，,]/g, '')); 
      let fragments = [];
      let targetParts = Math.floor(Math.random() * 3) + 2; 
      let cutPoints = [];
      
      for (let i = 1; i < pureChars.length; i++) {
        if (Math.random() < 0.35) cutPoints.push(i);
      }
      while (cutPoints.length < targetParts - 1 && cutPoints.length < pureChars.length - 1) {
         let p = Math.floor(Math.random() * (pureChars.length - 1)) + 1;
         if (!cutPoints.includes(p)) cutPoints.push(p);
      }
      cutPoints.sort((a,b) => a-b);

      let last = 0;
      for (let p of cutPoints) {
        fragments.push(pureChars.slice(last, p).join(''));
        last = p;
      }
      fragments.push(pureChars.slice(last).join(''));

      fragments = fragments.sort(() => Math.random() - 0.5);
      let takeCount = Math.max(2, Math.floor(Math.random() * fragments.length) + 1);
      rawText = fragments.slice(0, takeCount).join('');
    }

    if (s.punctEnabled !== false && Math.random() < 0.25 && rawText.length > 1) {
      let puncts = ['，', '。', '！', '？', '…', '~', ' ', '、', '；', '：', '+', '=', '^', '-'];
      let resChars = Array.from(rawText);
      let maxInsertions = Math.floor(Math.random() * 3) + 1; 
      let insertions = Math.floor(Math.random() * Math.min(maxInsertions, resChars.length - 1)) + 1;
      
      for (let i = 0; i < insertions; i++) {
        let pos = Math.floor(Math.random() * (resChars.length - 1)) + 1;
        let punct = puncts[Math.floor(Math.random() * puncts.length)];
        resChars.splice(pos, 0, punct);
      }
      rawText = resChars.join('');
    }

    newMsg.text = rawText;

    if (s.trueCutEnabled !== false && newMsg.text.length > 1 && Math.random() < 0.13) {
      const chars = Array.from(newMsg.text);
      if (chars.length > 1) {
        const cutIndex = Math.floor(chars.length * (0.4 + Math.random() * 0.2));
        const isCutEnd = Math.random() < 0.5;
        let cutText = isCutEnd ? chars.slice(0, cutIndex).join('') : chars.slice(cutIndex).join('');
        cutText = cutText.trim();
        if (cutText.length > 0 && /[^\s\p{P}]/u.test(cutText)) {
          newMsg.text = cutText;
          newMsg.cut = isCutEnd ? 'end' : 'start';
        }
      }
    }

    if (s.emotionEnabled !== false) {
      const emotions = ['开心', '激动', '伤心', '平静', '害羞', '期待', '疲惫', '温柔', '傲娇', '疑惑', '无奈', '挑逗', '暧昧', '尴尬', '失望', '混乱', '忙碌', '困倦', '思念', '无语', '满足', '焦虑', '空白', '不知所措', '烦躁', '空闲', '发呆', '孤单', '心口不一'];
      newMsg.emotion = emotions[Math.floor(Math.random() * emotions.length)];
    }
    if (s.intentEnabled !== false) {
      const intents = ['不想说话', '想和你聊聊', '逃避话题', '不知道说什么', '词穷了', '喜欢这个话题', '不太感兴趣', '商量一下', '随便说说', '感觉尴尬', '冷淡', '继续这个话题', '很感兴趣', '不得不离开', '想要结束话题', '不想结束', '热火朝天', '迷恋这个话题', '渴望亲密', '想要陪伴', '想要独处'];
      newMsg.intent = intents[Math.floor(Math.random() * intents.length)];
    }
  }

  if (isFirst && userMsgs.length > 0) {
    let isAdvancedQuoteTriggered = false;

    if (s.advancedQuoteEnabled !== false && Math.random() < 0.05) {
      const recentTexts = userMsgs.filter(m => m.type === 'text' && m.text.trim().length > 1);
      if (recentTexts.length > 0) {
        const pickedMsg = recentTexts[Math.floor(Math.random() * recentTexts.length)];
        let rawStr = pickedMsg.text.trim();
        
        let resultStr = rawStr;
        if (rawStr.length > 3 && Math.random() < 0.6) {
          let chars = Array.from(rawStr);
          let start = Math.floor(Math.random() * (chars.length - 2));
          let len = 2 + Math.floor(Math.random() * (chars.length - start));
          resultStr = chars.slice(start, start + len).join('');
        }

        newMsg.type = 'text';
        newMsg.text = resultStr;
        newMsg.quoteAdvanced = true; 
        
        if (s.emotionEnabled !== false) {
          const emotions = ['开心', '激动', '伤心', '平静', '害羞', '期待', '疲惫', '温柔', '傲娇', '疑惑', '无奈', '挑逗', '暧昧', '尴尬', '失望', '混乱', '忙碌', '困倦', '思念', '无语', '满足', '焦虑', '空白', '不知所措', '烦躁', '空闲', '发呆', '孤单', '心口不一']
          newMsg.emotion = emotions[Math.floor(Math.random() * emotions.length)];
        }
        if (s.intentEnabled !== false) {
          const intents = ['不想说话', '想和你聊聊', '逃避话题', '不知道说什么', '词穷了', '喜欢这个话题', '不太感兴趣', '商量一下', '随便说说', '感觉尴尬', '冷淡', '继续这个话题', '很感兴趣', '不得不离开', '想要结束话题', '不想结束', '热火朝天', '迷恋这个话题', '渴望亲密', '想要陪伴', '想要独处'];
          newMsg.intent = intents[Math.floor(Math.random() * intents.length)];
        }

        isAdvancedQuoteTriggered = true;
      }
    } 

    if (!isAdvancedQuoteTriggered && s.dreamQuoteEnabled !== false && Math.random() < 0.15) {
      const picked = userMsgs[Math.floor(Math.random() * userMsgs.length)];
      newMsg.quote = { text: picked.type === 'text' ? picked.text : '[图片/表情]', senderName: state.profile.name || '我', msgId: -1, type: picked.type };
      if (picked.type === 'sticker') newMsg.quote.stickerData = picked.stickerData;
      if (picked.type === 'image') newMsg.quote.imageData = picked.imageData;
    }
  }

  msgs.push(newMsg);
  saveState();
  
  if (document.getElementById('pageChat').classList.contains('active') && state.currentChatId === chatId) {
    renderChatMessages();
  }

  setTimeout(() => {
    const msgsList = state.chatSessions[chatId];
    if (!msgsList) return;
    
    const dreamObj = state.dreams.find(d => d.id === chatId);
    const dreamName = dreamObj ? dreamObj.name : '梦角';

    if (Math.random() < 0.1) {
      const userMsgs = msgsList.filter(m => m.from === 'user' && !m.reaction && (m.type === 'text' || m.type === 'sticker' || m.type === 'image'));
      if (userMsgs.length > 0) {
        const targetUserMsg = userMsgs[userMsgs.length - 1];
        targetUserMsg.reaction = {
          type: Math.random() < 0.8 ? 'like' : 'dislike',
          by: dreamName
        };
        saveState();
        if (state.currentChatId === chatId && document.getElementById('pageChat').classList.contains('active')) {
          renderChatMessages();
        }
      }
    }

    if (Math.random() < 0.1) {
      const dreamMsgs = msgsList.filter(m => m.from === 'dream' && !m.reaction && (m.type === 'text' || m.type === 'sticker'));
      if (dreamMsgs.length > 0) {
        const targetDreamMsg = dreamMsgs[dreamMsgs.length - 1];
        targetDreamMsg.reaction = {
          type: Math.random() < 0.5 ? 'like' : 'dislike',
          by: dreamName
        };
        saveState();
        if (state.currentChatId === chatId && document.getElementById('pageChat').classList.contains('active')) {
          renderChatMessages();
        }
      }
    }
  }, 1500);

  if (Math.random() < 0.03) {
    setTimeout(() => {
      const msgsList = state.chatSessions[chatId];
      if (!msgsList) return;
      const dreamObj = state.dreams.find(d => d.id === chatId);
      const dreamName = dreamObj ? dreamObj.name : '梦角';

      for (let i = msgsList.length - 1; i >= 0; i--) {
        const m = msgsList[i];
        if (m.from === 'dream' && !m.recalled && (m.type === 'text' || m.type === 'sticker')) {
          msgsList[i] = { 
            from: 'system', 
            type: 'text', 
            text: `「${dreamName}」撤回了一条消息`, 
            time: Date.now() 
          };
          saveState();
          
          if (state.currentChatId === chatId && document.getElementById('pageChat').classList.contains('active')) {
            renderChatMessages();
          }
          break; 
        }
      }
    }, 3000 + Math.random() * 5000);
  }

  if (s.pushEnabled && Notification.permission === 'granted') {
    pushNotification(state.dreams.find(d=>d.id===chatId)?.name || '梦角', newMsg.type === 'text' ? newMsg.text : '[消息]');
  }
}

// ================= 拍一拍功能 =================
// 初始化词条（如果没数据的话）
if (!state.pokes) {
  state.pokes = ["拍了拍对方", "戳了戳脸颊", "摸了摸头"];
}

function openPokePanel() {
  // 隐藏其他面板
  document.getElementById('actionMenuPanel').style.display = 'none';
  document.getElementById('chatStickerPanel').style.display = 'none';
  // 显示拍一拍
  const panel = document.getElementById('pokePanel');
  panel.style.display = 'block';
  renderPokes();
}

function renderPokes() {
  const container = document.getElementById('pokeListContainer');
  if (!container) return;
  
  if (state.pokes.length === 0) {
    container.innerHTML = '<div style="font-size:12px; color:#999; text-align:center; padding:20px;">暂无词条，点上方添加</div>';
    return;
  }

  container.innerHTML = state.pokes.map((text, index) => `
    <div style="display:flex; justify-content:space-between; align-items:center; background:#fff; padding:10px 12px; border-radius:10px; box-shadow:0 1px 4px rgba(0,0,0,0.02);">
      <span style="font-size:14px; color:#333; cursor:pointer; flex:1;" onclick="sendPoke('${text.replace(/'/g, "\\'")}')">${text}</span>
      <span style="font-size:16px; color:var(--red); cursor:pointer; padding:0 6px;" onclick="deletePoke(${index})">×</span>
    </div>
  `).join('');
}

function addPokeText() {
  const input = prompt('输入拍一拍内容（支持批量添加，用换行或逗号隔开）：');
  if (!input || !input.trim()) return;
  
  // 支持多种符号分割
  const lines = input.split(/[\n,，;；]/).map(s => s.trim()).filter(s => s);
  if (lines.length === 0) return;
  
  let added = 0;
  lines.forEach(line => {
    if (state.pokes.indexOf(line) === -1) {
      state.pokes.push(line);
      added++;
    }
  });
  
  if (added > 0) {
    saveState();
    renderPokes();
    showToast('已添加 ' + added + ' 条拍一拍');
  } else {
    showToast('词条已存在');
  }
}

function deletePoke(index) {
  state.pokes.splice(index, 1);
  saveState();
  renderPokes();
  showToast('已删除');
}

function sendPoke(text) {
  if (!state.currentChatId) return;
  const senderName = state.profile.name || '我';
  
  if (!state.chatSessions[state.currentChatId]) state.chatSessions[state.currentChatId] = [];
  
  // 存入聊天记录，类型标记为 poke
  state.chatSessions[state.currentChatId].push({
    from: 'user',
    type: 'poke',
    text: text,
    senderName: senderName,
    time: Date.now()
  });
  
  document.getElementById('pokePanel').style.display = 'none';
  saveState();
  renderChatMessages();
  
  // 触发梦角回复
  triggerDreamReply();
}

// ================= 图片发送功能 =================
function triggerSendImage() {
  closeAllBottomPanels(); // 关闭底部面板
  
  var input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.onchange = function(e) {
    var file = e.target.files[0];
    if (!file) return;
    
    var reader = new FileReader();
    reader.onload = function(ev) {
      var img = new Image();
      img.onload = function() {
        // 压缩图片
        var canvas = document.createElement('canvas');
        var MAX_WIDTH = 600;
        var width = img.width;
        var height = img.height;
        if (width > MAX_WIDTH) { height *= MAX_WIDTH / width; width = MAX_WIDTH; }
        
        canvas.width = width;
        canvas.height = height;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        var compressedDataUrl = canvas.toDataURL('image/jpeg', 0.7);
        
        // 存入聊天记录
        if (!state.currentChatId) return;
        if (!state.chatSessions[state.currentChatId]) state.chatSessions[state.currentChatId] = [];
        
        state.chatSessions[state.currentChatId].push({ 
          from: 'user', 
          type: 'image', 
          imageData: compressedDataUrl, 
          time: Date.now(), 
          status: 'unread' 
        });
        
        saveState();
        renderChatMessages();
        triggerDreamReply(); // 触发梦角回复
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };
  input.click();
}

// ================= 消息统计功能 =================
function openStats() {
  closeAllBottomPanels();
  
  const content = document.getElementById('statsContent');
  const msgs = state.chatSessions[state.currentChatId] || [];
  
  if (msgs.length === 0) {
    content.innerHTML = '<div style="text-align:center;color:#999;padding:20px;">还没有消息</div>';
    document.getElementById('statsPanel').style.display = 'block';
    document.getElementById('statsMask').style.display = 'block';
    return;
  }

  let userCount = 0, dreamCount = 0;
  let textCount = {};
  
  // 遍历聊天记录，统计条数和高频词
  msgs.forEach(m => {
    // 👇 核心修复：如果是系统消息，或者拍一拍，直接跳过，不参与任何统计
    if (m.from === 'system' || m.type === 'poke') return; 
    
    // 统计双方消息总数（只统计用户和梦角）
    if (m.from === 'user') userCount++;
    else if (m.from === 'dream') dreamCount++;
    
    // 👇 核心修复：只统计双方发出的纯文字，绝对不统计系统小字
    if (m.type === 'text' && (m.from === 'user' || m.from === 'dream')) {
      const t = m.text;
      if (t && typeof t === 'string' && t.trim()) {
        textCount[t] = (textCount[t] || 0) + 1;
      }
    }
  });

  const dream = state.dreams.find(x => x.id === state.currentChatId);
  const dreamName = dream ? dream.name : '梦角';

  let html = '';
  
  // 渲染顶部双方消息数
  html += '<div style="display:flex;gap:10px;margin-bottom:16px;">';
  html += '<div style="flex:1;text-align:center;padding:14px;background:#f8f8fa;border-radius:12px;">';
  html += '<div style="font-size:22px;font-weight:600;color:#333;">' + userCount + '</div>';
  html += '<div style="font-size:12px;color:#888;margin-top:4px;">我发的</div>';
  html += '</div>';
  html += '<div style="flex:1;text-align:center;padding:14px;background:#f8f8fa;border-radius:12px;">';
  html += '<div style="font-size:22px;font-weight:600;color:#333;">' + dreamCount + '</div>';
  html += '<div style="font-size:12px;color:#888;margin-top:4px;">' + dreamName + ' 发的</div>';
  html += '</div>';
  html += '</div>';

  // 排序并提取前5名高频句子
  const topArr = Object.keys(textCount).map(k => {
    return { text: k, count: textCount[k] };
  }).sort((a, b) => b.count - a.count).slice(0, 5);

  if (topArr.length > 0) {
    html += '<div style="font-size:13px;color:#999;margin-bottom:10px;">说得最多的前 5 句</div>';
    topArr.forEach((item, i) => {
      html += '<div style="display:flex;align-items:center;padding:8px 12px;background:#f8f8fa;border-radius:10px;margin-bottom:6px;">';
      html += '<span style="font-size:12px;color:#999;margin-right:10px;min-width:16px;">' + (i+1) + '</span>';
      html += '<span style="flex:1;font-size:13px;color:#333;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + item.text + '</span>';
      html += '<span style="font-size:12px;color:#888;margin-left:8px;">×' + item.count + '</span>';
      html += '</div>';
    });
  }

  content.innerHTML = html;
  document.getElementById('statsMask').style.display = 'flex'; // 用 flex 来完美居中
}

function closeStats() {
  document.getElementById('statsPanel').style.display = 'none';
  document.getElementById('statsMask').style.display = 'none';
}

// ================= 状态检测功能 =================
function getStatusData(dreamId) {
  if (!state.settings) state.settings = {};
  if (!state.settings.statusData) state.settings.statusData = {};
  
  // 如果这个梦角还没有状态数据，初始化默认词库
  if (!state.settings.statusData[dreamId]) {
    state.settings.statusData[dreamId] = {
      moodValues: ['开心', '平静', '想你', '有点累', '满足', '幸福'],
      doingValues: ['正在看书', '正在发呆', '正在想你', '正在工作', '正在休息', '正在散步'],
      cooldownUntil: 0,
      lastResult: null
    };
  }
  return state.settings.statusData[dreamId];
}

function openStatusCheck() {
  closeAllBottomPanels();
  if (!state.currentChatId) return;
  
  const dream = state.dreams.find(d => d.id === state.currentChatId);
  if (!dream) return;

  const data = getStatusData(state.currentChatId);
  const now = Date.now();

  // 检查是否在 5 分钟冷却期内
  if (data.cooldownUntil > now && data.lastResult) {
    renderStatusPanel(dream, data.lastResult, true);
    return;
  }

  // 生成随机状态
  const moodVal = 30 + Math.floor(Math.random() * 70);
  const energyVal = 20 + Math.floor(Math.random() * 80);
  const moodText = data.moodValues[Math.floor(Math.random() * data.moodValues.length)] || '……';
  const doingText = data.doingValues[Math.floor(Math.random() * data.doingValues.length)] || '……';

  // 记录冷却时间 (5分钟) 和结果
  data.cooldownUntil = Date.now() + 5 * 60 * 1000;
  data.lastResult = { moodVal, energyVal, moodText, doingText };
  saveState();

  renderStatusPanel(dream, data.lastResult, false);
  document.getElementById('statusMask').style.display = 'flex';
}

function closeStatusCheck() {
  document.getElementById('statusMask').style.display = 'none';
}

function renderStatusPanel(dream, result, isCooldown) {
  const avatar = dream.avatar || `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='44' height='44' viewBox='0 0 44 44'%3E%3Ccircle cx='22' cy='22' r='22' fill='%23ffe0e8'/%3E%3Ctext x='22' y='26' text-anchor='middle' fill='%23d6336c' font-size='20'%3E💜%3C/text%3E%3C/svg%3E`;
  
  let html = '';
  html += '<div style="display:flex;align-items:center;gap:12px;margin-bottom:16px;">';
  html += `<img src="${avatar}" style="width:44px;height:44px;border-radius:50%;object-fit:cover;">`;
  html += `<span style="font-size:16px;font-weight:600;color:var(--text);">${dream.name}</span>`;
  html += '</div>';

  html += '<div style="margin-bottom:14px;">';
  html += '<div style="font-size:12px;color:#86868b;margin-bottom:4px;">💗 心情值</div>';
  html += `<div style="width:100%;height:10px;background:#f0f0f5;border-radius:5px;overflow:hidden;position:relative;"><div style="height:100%;width:${result.moodVal}%;background:linear-gradient(90deg,#ffb6c1,#ff6b9d);border-radius:5px;transition:width 0.6s;"></div></div>`;
  html += `<div style="font-size:12px;font-weight:600;color:#333;text-align:right;margin-top:4px;">${result.moodVal}%</div>`;
  html += '</div>';

  html += '<div style="margin-bottom:16px;">';
  html += '<div style="font-size:12px;color:#86868b;margin-bottom:4px;">⚡ 能量值</div>';
  html += `<div style="width:100%;height:10px;background:#f0f0f5;border-radius:5px;overflow:hidden;position:relative;"><div style="height:100%;width:${result.energyVal}%;background:linear-gradient(90deg,#a8e6cf,#34c759);border-radius:5px;transition:width 0.6s;"></div></div>`;
  html += `<div style="font-size:12px;font-weight:600;color:#333;text-align:right;margin-top:4px;">${result.energyVal}%</div>`;
  html += '</div>';

  html += `<div style="background:#f8f8fa;border-radius:14px;padding:16px;text-align:center;margin-bottom:14px;">
    <div style="font-size:16px;font-weight:600;color:#1d1d1f;margin-bottom:4px;">${result.moodText}</div>
    <div style="font-size:11px;color:#bbb;margin-top:10px;">正在做什么</div>
    <div style="font-size:13px;color:#86868b;margin-top:4px;line-height:1.5;">${result.doingText}</div>
  </div>`;

  if (isCooldown) {
    html += `<div style="text-align:center;font-size:12px;color:#ff9500;margin-bottom:10px;">状态还在冷却中，稍后再试吧</div>`;
  }

  html += `<button onclick="openStatusEdit('${dream.id}')" style="width:100%;padding:10px;border-radius:12px;border:1px solid #e5e5ea;background:#fff;color:#333;font-size:14px;cursor:pointer;margin-bottom:8px;">编辑词库</button>`;

  document.getElementById('statusContent').innerHTML = html;
}

function openStatusEdit(dreamId) {
  const data = getStatusData(dreamId);
  const dream = state.dreams.find(d => d.id === dreamId);
  if (!dream) return;

  let html = '';
  html += '<div style="font-size:13px;font-weight:600;margin-bottom:8px;">心情文字</div>';
  data.moodValues.forEach((v, i) => {
    html += `<div style="display:flex;gap:8px;margin-bottom:8px;align-items:center;">
      <input type="text" value="${v.replace(/"/g, '&quot;')}" onchange="updateStatusMood('${dreamId}',${i},this.value)" style="flex:1;padding:8px 12px;border:1px solid #e5e5ea;border-radius:8px;font-size:13px;outline:none;">
      <span onclick="deleteStatusMood('${dreamId}',${i})" style="width:28px;height:28px;border-radius:50%;background:#ffe0e0;color:#ff3b30;display:flex;align-items:center;justify-content:center;font-size:14px;cursor:pointer;flex-shrink:0;">×</span>
    </div>`;
  });
  html += `<button onclick="addStatusMood('${dreamId}')" style="width:100%;padding:8px;border:1px dashed #e5e5ea;border-radius:8px;background:transparent;color:#007aff;font-size:13px;cursor:pointer;margin-bottom:16px;">+ 添加心情</button>`;

  html += '<div style="font-size:13px;font-weight:600;margin-bottom:8px;">正在做什么</div>';
  data.doingValues.forEach((v, i) => {
    html += `<div style="display:flex;gap:8px;margin-bottom:8px;align-items:center;">
      <input type="text" value="${v.replace(/"/g, '&quot;')}" onchange="updateStatusDoing('${dreamId}',${i},this.value)" style="flex:1;padding:8px 12px;border:1px solid #e5e5ea;border-radius:8px;font-size:13px;outline:none;">
      <span onclick="deleteStatusDoing('${dreamId}',${i})" style="width:28px;height:28px;border-radius:50%;background:#ffe0e0;color:#ff3b30;display:flex;align-items:center;justify-content:center;font-size:14px;cursor:pointer;flex-shrink:0;">×</span>
    </div>`;
  });
  html += `<button onclick="addStatusDoing('${dreamId}')" style="width:100%;padding:8px;border:1px dashed #e5e5ea;border-radius:8px;background:transparent;color:#007aff;font-size:13px;cursor:pointer;margin-bottom:16px;">+ 添加状态</button>`;

  html += `<button onclick="openStatusCheck()" style="width:100%;padding:12px;border-radius:12px;border:none;background:#007aff;color:#fff;font-size:15px;font-weight:600;cursor:pointer;">完成</button>`;

  document.getElementById('statusContent').innerHTML = html;
}

function updateStatusMood(dreamId, idx, val) {
  const data = getStatusData(dreamId);
  if (idx >= 0 && idx < data.moodValues.length) { data.moodValues[idx] = val; saveState(); }
}
function deleteStatusMood(dreamId, idx) {
  const data = getStatusData(dreamId);
  data.moodValues.splice(idx, 1);
  if (data.moodValues.length === 0) data.moodValues.push('……');
  saveState();
  openStatusEdit(dreamId);
}
function addStatusMood(dreamId) {
  const data = getStatusData(dreamId);
  data.moodValues.push('新心情');
  saveState();
  openStatusEdit(dreamId);
}

function updateStatusDoing(dreamId, idx, val) {
  const data = getStatusData(dreamId);
  if (idx >= 0 && idx < data.doingValues.length) { data.doingValues[idx] = val; saveState(); }
}
function deleteStatusDoing(dreamId, idx) {
  const data = getStatusData(dreamId);
  data.doingValues.splice(idx, 1);
  if (data.doingValues.length === 0) data.doingValues.push('……');
  saveState();
  openStatusEdit(dreamId);
}
function addStatusDoing(dreamId) {
  const data = getStatusData(dreamId);
  data.doingValues.push('正在做什么');
  saveState();
  openStatusEdit(dreamId);
}

// ================= 通话核心逻辑 =================
let callState = 'idle'; // idle, dialing, ringing, connected, minimized
let callTimerInterval = null;
let callStartTime = 0;

function openCallPanel() {
  closeAllBottomPanels();
  if (!state.currentChatId) return;
  if (callState !== 'idle') return showToast('正在通话中');
  
  const dream = state.dreams.find(d => d.id === state.currentChatId);
  if (!dream) return;

  startDial(dream);
}

function startDial(dream) {
  callState = 'dialing';
  document.getElementById('callOverlay').style.display = 'flex';
  document.getElementById('callMini').style.display = 'none';
  
  // 设置头像和名字
  const avatar = dream.avatar || `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='80' viewBox='0 0 80 80'%3E%3Ccircle cx='40' cy='40' r='40' fill='%23ffe0e8'/%3E%3Ctext x='40' y='44' text-anchor='middle' fill='%23d6336c' font-size='28'%3E💜%3C/text%3E%3C/svg%3E`;
  document.getElementById('callAvatar').src = avatar;
  document.getElementById('callName').textContent = dream.name;
  document.getElementById('callStatus').textContent = '正在呼叫…';
  document.getElementById('callTimer').style.display = 'none';
  document.getElementById('callTimer').textContent = '00:00:00';
  
  // 按钮变成“取消”
  document.getElementById('callButtons').innerHTML = `
    <button onclick="hangupCall()" style="width:64px; height:64px; border-radius:50%; border:none; background:#eb5545; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:6px; cursor:pointer;">
      <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="transform: rotate(135deg);"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>
    </button>
  `;

  // 模拟对方接听 (2-4秒后)
  setTimeout(() => {
    if (callState === 'dialing') {
      // 90% 概率接听，10% 概率拒绝
      if (Math.random() < 0.9) {
        callState = 'connected';
        callStartTime = Date.now();
        document.getElementById('callStatus').textContent = '通话中';
        document.getElementById('callTimer').style.display = 'block';
        
        // 计时器
        if (callTimerInterval) clearInterval(callTimerInterval);
        callTimerInterval = setInterval(updateCallTimer, 1000);

        // 按钮变成“挂断”和“最小化”
        document.getElementById('callButtons').innerHTML = `
          <button onclick="minimizeCall()" style="width:64px; height:64px; border-radius:50%; border:none; background:rgba(0,0,0,0.05); display:flex; align-items:center; justify-content:center; cursor:pointer;">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#333" stroke-width="2"><line x1="5" y1="12" x2="19" y2="12"/></svg>
          </button>
          <button onclick="hangupCall()" style="width:64px; height:64px; border-radius:50%; border:none; background:#eb5545; display:flex; align-items:center; justify-content:center; cursor:pointer; animation: pulse 2s infinite;">
            <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="transform: rotate(135deg);"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>
          </button>
        `;
      } else {
        // 拒绝接听
        showToast('对方已拒绝');
        endCall('对方已拒绝');
      }
    }
  }, 2000 + Math.random() * 2000);
}

function updateCallTimer() {
  if (callState !== 'connected' && callState !== 'minimized') return;
  const elapsed = Math.floor((Date.now() - callStartTime) / 1000);
  const h = String(Math.floor(elapsed / 3600)).padStart(2, '0');
  const m = String(Math.floor((elapsed % 3600) / 60)).padStart(2, '0');
  const s = String(elapsed % 60).padStart(2, '0');
  const timeStr = `${h}:${m}:${s}`;
  
  const timerEl = document.getElementById('callTimer');
  if (timerEl) timerEl.textContent = timeStr;
  
  const miniTimeEl = document.getElementById('miniTime');
  if (miniTimeEl) miniTimeEl.textContent = `${m}:${s}`;
}

function minimizeCall() {
  if (callState !== 'connected') return;
  callState = 'minimized';
  document.getElementById('callOverlay').style.display = 'none';
  const mini = document.getElementById('callMini');
  mini.style.display = 'flex';
  document.getElementById('miniAvatar').src = document.getElementById('callAvatar').src;
}

function expandCall() {
  if (callState !== 'minimized') return;
  callState = 'connected';
  document.getElementById('callMini').style.display = 'none';
  document.getElementById('callOverlay').style.display = 'flex';
}

function hangupCall() {
  if (callState === 'idle') return;
  endCall('已挂断');
}

function endCall(reason) {
  let sysMsg = '';
  if (callState === 'dialing') {
    sysMsg = '通话已取消';
  } else {
    const elapsed = Math.floor((Date.now() - callStartTime) / 1000);
    const m = String(Math.floor((elapsed % 3600) / 60)).padStart(2, '0');
    const s = String(elapsed % 60).padStart(2, '0');
    sysMsg = `通话结束，时长 ${m}:${s}`;
  }
  writeCallSystemMsg(sysMsg);
  endCallCore();
}

// ================= 梦角主动来电逻辑 =================
let incomingCallTimer = null;

function triggerIncomingCall() {
  if (callState !== 'idle') return; // 正在通话中，不被打扰
  if (!state.dreams || state.dreams.length === 0) return;

  // 随机挑一个梦角打给你（优先当前聊天的，否则随机）
  let dream = null;
  if (state.currentChatId) {
    dream = state.dreams.find(d => d.id === state.currentChatId);
  }
  if (!dream) {
    dream = state.dreams[Math.floor(Math.random() * state.dreams.length)];
  }

    callState = 'ringing'; // 响铃状态
  const overlay = document.getElementById('callOverlay');
  overlay.style.display = 'flex';
  document.getElementById('callMini').style.display = 'none';

  // ===== 新增：来电系统通知 =====
  // ===== 新增：来电震动 + 通知检测 =====
  // 1. 手机震动（大部分手机浏览器支持，能让你马上感觉到）
  if (navigator.vibrate) {
    navigator.vibrate([500, 500, 500, 500, 500, 500, 500, 500]);
  }

  // 2. 系统通知（必须要在设置里开启了推送权限才会弹）
  if (state.settings && state.settings.pushEnabled && "Notification" in window && Notification.permission === "granted") {
    try {
      const notif = new Notification('📞 ' + dream.name, {
        body: '正在呼叫你…',
        tag: 'incoming-call',
        requireInteraction: true, // 常驻通知
        silent: false
      });
      notif.onclick = function () {
        window.focus();
        expandCall();
        notif.close();
      };
      window._incomingCallNotif = notif;
    } catch (e) {
      console.log('来电通知失败', e);
    }
  }

  const avatar = dream.avatar || `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='80' viewBox='0 0 80 80'%3E%3Ccircle cx='40' cy='40' r='40' fill='%23ffe0e8'/%3E%3Ctext x='40' y='44' text-anchor='middle' fill='%23d6336c' font-size='28'%3E💜%3C/text%3E%3C/svg%3E`;
  
  document.getElementById('callAvatar').src = avatar;
  document.getElementById('callName').textContent = dream.name;
  document.getElementById('callStatus').textContent = '来电中…';
  document.getElementById('callTimer').style.display = 'none';

  // 渲染拒绝/接听按钮
  document.getElementById('callButtons').innerHTML = `
    <button onclick="rejectCall()" style="width:64px; height:64px; border-radius:50%; border:none; background:#eb5545; display:flex; align-items:center; justify-content:center; cursor:pointer;">
      <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="transform: rotate(135deg);"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>
    </button>
    <button onclick="answerCall('${dream.id}')" style="width:64px; height:64px; border-radius:50%; border:none; background:#07c160; display:flex; align-items:center; justify-content:center; cursor:pointer; animation: pulse 2s infinite;">
      <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>
    </button>
  `;

  // 如果 15 秒不接，自动变成未接来电
  if (incomingCallTimer) clearTimeout(incomingCallTimer);
  incomingCallTimer = setTimeout(() => {
    if (callState === 'ringing') {
      showToast('未接来电 - ' + dream.name);
      writeCallSystemMsg('未接来电');
      endCallCore();
    }
  }, 15000);
}

function answerCall(dreamId) {
  if (incomingCallTimer) clearTimeout(incomingCallTimer);

  // ===== 新增：接通后关闭来电通知 =====
  if (window._incomingCallNotif) {
    try { window._incomingCallNotif.close(); } catch (e) {}
    window._incomingCallNotif = null;
  }

  callState = 'connected';
  callStartTime = Date.now();
  
  document.getElementById('callStatus').textContent = '通话中';
  document.getElementById('callTimer').style.display = 'block';
  document.getElementById('callTimer').textContent = '00:00:00';

  if (callTimerInterval) clearInterval(callTimerInterval);
  callTimerInterval = setInterval(updateCallTimer, 1000);

  // 切换为接听后的按钮
  document.getElementById('callButtons').innerHTML = `
    <button onclick="minimizeCall()" style="width:64px; height:64px; border-radius:50%; border:none; background:rgba(0,0,0,0.05); display:flex; align-items:center; justify-content:center; cursor:pointer;">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#333" stroke-width="2"><line x1="5" y1="12" x2="19" y2="12"/></svg>
    </button>
    <button onclick="hangupCall()" style="width:64px; height:64px; border-radius:50%; border:none; background:#eb5545; display:flex; align-items:center; justify-content:center; cursor:pointer;">
      <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="transform: rotate(135deg);"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>
    </button>
  `;
}

function rejectCall() {
  if (incomingCallTimer) clearTimeout(incomingCallTimer);
  writeCallSystemMsg('已拒绝');
  endCallCore();
  showToast('已拒绝来电');
}

function writeCallSystemMsg(text) {
  if (state.currentChatId) {
    if (!state.chatSessions[state.currentChatId]) state.chatSessions[state.currentChatId] = [];
    state.chatSessions[state.currentChatId].push({ from: 'system', type: 'text', text: text, time: Date.now() });
    saveState();
    if (document.getElementById('pageChat').classList.contains('active')) {
      renderChatMessages();
    }
  }
}

function endCallCore() {
  // ===== 新增：关闭来电通知 =====
  if (window._incomingCallNotif) {
    try { window._incomingCallNotif.close(); } catch (e) {}
    window._incomingCallNotif = null;
  }

  document.getElementById('callOverlay').style.display = 'none';
  document.getElementById('callMini').style.display = 'none';
  if (callTimerInterval) { clearInterval(callTimerInterval); callTimerInterval = null; }
  callState = 'idle';
  callStartTime = 0;
}

// 定时器：每 45 秒随机检测一次是否来电
setInterval(() => {
  if (callState === 'idle' && Math.random() < 0.003) { // 0.3% 概率触发
    triggerIncomingCall();
  }
}, 45000);

// ================= 红包功能核心逻辑 =================
function openRedPacketPanel() {
  closeAllBottomPanels();
  if (!state.currentChatId) return;
  document.getElementById('rpAmount').value = '';
  document.getElementById('rpMessage').value = '';
  document.getElementById('redPacketPanel').style.display = 'flex';
}

function closeRedPacketPanel() {
  document.getElementById('redPacketPanel').style.display = 'none';
}

function closeRedPacketDetail() {
  document.getElementById('redPacketDetail').style.display = 'none';
}

function sendRedPacket() {
  let amount = parseFloat(document.getElementById('rpAmount').value);
  if (isNaN(amount) || amount <= 0) return showToast('请输入有效金额');
  amount = Math.floor(amount * 100) / 100;
  
  let msg = document.getElementById('rpMessage').value.trim() || '大吉大利，恭喜发财';
  
  const packet = {
    from: 'user',
    type: 'redpacket',
    packetId: 'rp_' + Date.now(),
    totalAmount: amount,
    message: msg,
    claimed: [],
    refunded: false,
    time: Date.now()
  };
  
  if (!state.chatSessions[state.currentChatId]) state.chatSessions[state.currentChatId] = [];
  state.chatSessions[state.currentChatId].push(packet);
  saveState();
  renderChatMessages();
  closeRedPacketPanel();

  // 梦角有 85% 概率领取，15% 概率退回
  const chatId = state.currentChatId;
  setTimeout(() => {
    if (Math.random() < 0.85) {
      claimRedPacket(packet.packetId, chatId);
    } else {
      refundRedPacket(packet.packetId, chatId);
    }
  }, 2000 + Math.random() * 3000);
}

function claimRedPacket(packetId, chatId) {
  const msgs = state.chatSessions[chatId] || [];
  const packet = msgs.find(m => m.packetId === packetId);
  if (!packet || packet.refunded || packet.claimed.length > 0) return;

  const dream = state.dreams.find(d => d.id === chatId);
  if (!dream) return;

  // 梦角领取
  packet.claimed.push({ userId: chatId, name: dream.name, amount: packet.totalAmount, time: Date.now() });
  
  // 钱进小金库
  if (!dream.balance) dream.balance = 0;
  dream.balance = Math.floor((dream.balance + packet.totalAmount) * 100) / 100;

  msgs.push({ from: 'system', type: 'text', text: '「' + dream.name + '」领取了你的红包', time: Date.now() });
  saveState();
  
  if (state.currentChatId === chatId && document.getElementById('pageChat').classList.contains('active')) {
    renderChatMessages();
  }
}

function refundRedPacket(packetId, chatId) {
  const msgs = state.chatSessions[chatId] || [];
  const packet = msgs.find(m => m.packetId === packetId);
  if (!packet || packet.refunded) return;
  
  const dream = state.dreams.find(d => d.id === chatId);
  packet.refunded = true;
  
  msgs.push({ from: 'system', type: 'text', text: '「' + dream.name + '」退回了红包', time: Date.now() });
  saveState();
  
  if (state.currentChatId === chatId && document.getElementById('pageChat').classList.contains('active')) {
    renderChatMessages();
  }
}

function openRedPacketDetail(packetId) {
  if (!state.currentChatId) return;
  const msgs = state.chatSessions[state.currentChatId] || [];
  const packet = msgs.find(m => m.packetId === packetId);
  if (!packet) return;

  document.getElementById('rpdSender').textContent = '来自 ' + (state.profile.name || '我') + ' 的红包';
  document.getElementById('rpdAmount').textContent = packet.totalAmount.toFixed(2);
  document.getElementById('rpdMessage').textContent = packet.message;

  let html = '';
  if (packet.refunded) {
    html += '<div style="text-align:center;color:${subColor};font-size:13px;padding:20px 0;">已退回</div>';
  } else if (packet.claimed.length === 0) {
    html += '<div style="text-align:center;color:${subColor};font-size:13px;padding:20px 0;">等待对方领取...</div>';
  } else {
    html += '<div style="font-size:12px;color:${subColor};margin-bottom:10px;">已领取</div>';
    packet.claimed.forEach(c => {
      html += `<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid #f0f0f5;">
        <span style="font-size:14px;color:#1d1d1f;">${c.name}</span>
        <span style="font-size:14px;font-weight:600;color:#fa5151;">${c.amount.toFixed(2)}</span>
      </div>`;
    });
  }
  document.getElementById('rpdClaimList').innerHTML = html;
  document.getElementById('redPacketDetail').style.display = 'flex';
}

// ================= 送礼功能 =================
const DEFAULT_GIFTS = [
  { name: '蛋糕', price: 5 },
  { name: '花', price: 10 },
  { name: '奶茶', price: 15 }
];

let giftEditMode = false;

function getGiftItems() {
  if (!state.giftItems || state.giftItems.length === 0) {
    state.giftItems = JSON.parse(JSON.stringify(DEFAULT_GIFTS));
    saveState();
  }
  return state.giftItems;
}

function openGiftPanel() {
  closeAllBottomPanels();
  if (!state.currentChatId) return;
  
  giftEditMode = false;
  updateGiftEditBtn();
  renderGiftList();
  document.getElementById('giftPanel').style.display = 'flex';
}

function closeGiftPanel() {
  document.getElementById('giftPanel').style.display = 'none';
}

function toggleGiftEditMode() {
  giftEditMode = !giftEditMode;
  updateGiftEditBtn();
  renderGiftList();
}

function updateGiftEditBtn() {
  const btn = document.getElementById('giftEditBtn');
  if (!btn) return;
  btn.textContent = giftEditMode ? '完成' : '编辑';
  btn.style.background = giftEditMode ? '#ff3b30' : '#fff';
  btn.style.color = giftEditMode ? '#fff' : '#007aff';
}

function renderGiftList() {
  const container = document.getElementById('giftListContainer');
  const items = getGiftItems();
  let html = '';

  if (giftEditMode) {
    items.forEach((g, i) => {
      html += `<div style="display:flex; align-items:center; gap:8px; padding:8px 0; border-bottom:1px solid #f0f0f5;">
        <input type="text" value="${g.name}" onchange="updateGiftName(${i}, this.value)" style="flex:2; padding:6px 10px; border:1px solid #e5e5ea; border-radius:8px; font-size:13px; outline:none; box-sizing:border-box;">
        <input type="number" value="${g.price}" step="0.01" min="0.01" onchange="updateGiftPrice(${i}, this.value)" style="flex:1; width:70px; padding:6px 10px; border:1px solid #e5e5ea; border-radius:8px; font-size:13px; outline:none; box-sizing:border-box;">
        <span onclick="deleteGiftItem(${i})" style="color:#ff3b30; cursor:pointer; font-size:16px; padding:0 4px;">×</span>
      </div>`;
    });
    html += `<button onclick="addGiftItem()" style="width:100%; margin-top:10px; padding:9px; border:1px dashed #e5e5ea; background:transparent; border-radius:10px; color:#007aff; font-size:13px; cursor:pointer;">+ 添加礼品</button>`;
  } else {
    if (items.length === 0) {
      html = '<div style="text-align:center; color:${subColor}; padding:30px 0; font-size:13px;">还没有礼品，点右上角「编辑」添加</div>';
    } else {
      items.forEach((g, i) => {
        html += `<div onclick="sendGift(${i})" style="display:flex; justify-content:space-between; align-items:center; padding:12px 14px; margin-bottom:8px; background:#f8f8fa; border-radius:12px; cursor:pointer;">
          <span style="font-size:14px; color:#1d1d1f;">${g.name}</span>
          <span style="font-size:13px; color:#fa5151; font-weight:600;">${g.price.toFixed(2)} 元</span>
        </div>`;
      });
    }
  }
  container.innerHTML = html;
}

function addGiftItem() {
  getGiftItems().push({ name: '新礼物', price: 1 });
  saveState();
  renderGiftList();
}

function updateGiftName(i, val) {
  state.giftItems[i].name = val.trim() || '未命名';
  saveState();
}

function updateGiftPrice(i, val) {
  let p = parseFloat(val) || 0;
  if (p < 0.01) p = 0.01;
  state.giftItems[i].price = Math.floor(p * 100) / 100;
  saveState();
}

function deleteGiftItem(i) {
  state.giftItems.splice(i, 1);
  saveState();
  renderGiftList();
}

function sendGift(index) {
  const gift = getGiftItems()[index];
  if (!gift) return;
  
  const countStr = prompt(`送几份「${gift.name}」？`, '1');
  if (countStr === null) return;
  const count = parseInt(countStr) || 0;
  if (count < 1) return showToast('请输入有效份数');

  const totalPrice = Math.floor(gift.price * count * 100) / 100;
  const packetId = 'gf_' + Date.now();

  const packet = {
    from: 'user',
    type: 'gift',
    packetId: packetId,
    giftName: gift.name,
    unitPrice: gift.price,
    count: count,
    totalPrice: totalPrice,
    claimed: [],
    refunded: false,
    time: Date.now()
  };

  if (!state.chatSessions[state.currentChatId]) state.chatSessions[state.currentChatId] = [];
  state.chatSessions[state.currentChatId].push(packet);
  saveState();
  renderChatMessages();
  closeGiftPanel();

    // 梦角决定领不领 (80%概率领取，20%拒收)
  const chatId = state.currentChatId;
  setTimeout(() => {
    const dream = state.dreams.find(d => d.id === chatId);
    if (!dream) return;
    
    if (Math.random() < 0.8) {
      packet.claimed.push({ userId: chatId, name: dream.name, time: Date.now() });
      state.chatSessions[chatId].push({ from: 'system', type: 'text', text: '「' + dream.name + '」领取了礼物', time: Date.now() });
    } else {
      packet.refunded = true;
      packet.refundReason = '梦角拒收';
      state.chatSessions[chatId].push({ from: 'system', type: 'text', text: '「' + dream.name + '」拒收了你的礼物', time: Date.now() });
    }
    saveState();
    
    if (state.currentChatId === chatId && document.getElementById('pageChat').classList.contains('active')) {
      renderChatMessages();
    }
  }, 2000 + Math.random() * 3000);
}

function openGiftDetail(packetId) {
  if (!state.currentChatId) return;
  const msgs = state.chatSessions[state.currentChatId] || [];
  const m = msgs.find(x => x.packetId === packetId);
  if (!m) return;

  document.getElementById('gdSender').textContent = '来自 ' + (state.profile.name || '我') + ' 的礼物';
  document.getElementById('gdName').textContent = m.giftName + ' ×' + m.count;
  document.getElementById('gdPrice').textContent = m.totalPrice.toFixed(2) + ' 元';

  let html = '';
  if (m.claimed.length === 0) {
    html += '<div style="text-align:center;color:${subColor};font-size:13px;padding:10px 0;">等待对方领取...</div>';
  } else {
    html += '<div style="font-size:12px;color:${subColor};margin-bottom:8px;">已领取</div>';
    m.claimed.forEach(c => {
      html += `<div style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px;color:#1d1d1f;">
        <span>${c.name}</span>
        <span style="color:#fa5151;font-weight:600;">${m.totalPrice.toFixed(2)} 元</span>
      </div>`;
    });
  }
  if (m.refunded) {
    html += `<div style="margin-top:10px;text-align:center;font-size:12px;color:${subColor};">已退回（${m.refundReason || '梦角拒绝'}）</div>`;
  }
  document.getElementById('gdActionArea').innerHTML = html;
  document.getElementById('giftDetail').style.display = 'flex';
}

function closeGiftDetail() {
  document.getElementById('giftDetail').style.display = 'none';
}

// ================= 抉择功能 =================
function openChoicePanel() {
  closeAllBottomPanels();
  if (!state.currentChatId) return;

  document.getElementById('choiceQuestionInput').value = '';
  document.getElementById('choiceOptionsContainer').innerHTML = '';
  addChoiceOption();
  addChoiceOption();

  document.getElementById('choiceModal').style.display = 'flex';
  setTimeout(() => {
    document.getElementById('choiceQuestionInput').focus();
  }, 100);
}

function closeChoiceModal() {
  document.getElementById('choiceModal').style.display = 'none';
}

function addChoiceOption() {
  const container = document.getElementById('choiceOptionsContainer');
  const count = container.querySelectorAll('.choice-opt-row').length;
  if (count >= 10) return showToast('最多 10 个选项');

  const row = document.createElement('div');
  row.className = 'choice-opt-row';
  row.style.cssText = 'display:flex; gap:8px; align-items:center;';
  row.innerHTML = `<input type="text" placeholder="选项 ${count + 1}" style="flex:1; padding:8px 12px; border:1px solid #e5e5ea; border-radius:10px; font-size:14px; outline:none;">
    <span class="choice-opt-del" style="color:#ff3b30; cursor:pointer; font-size:18px; padding:0 4px;">×</span>`;
  
  container.appendChild(row);

  row.querySelector('.choice-opt-del').onclick = function() {
    if (container.querySelectorAll('.choice-opt-row').length <= 2) {
      return showToast('至少保留 2 个选项');
    }
    row.remove();
  };
  
  row.querySelector('input').addEventListener('keydown', function(e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      addChoiceOption();
    }
  });
}

function sendChoice() {
  const question = document.getElementById('choiceQuestionInput').value.trim();
  if (!question) return showToast('请输入问题');

  const rows = document.querySelectorAll('#choiceOptionsContainer .choice-opt-row');
  const options = [];
  rows.forEach(r => {
    const v = r.querySelector('input').value.trim();
    if (v) options.push(v);
  });

  if (options.length < 2) return showToast('至少 2 个选项');

  if (!state.currentChatId) return;

  const packetId = 'ch_' + Date.now();
  const packet = {
    from: 'user',
    type: 'choice',
    packetId: packetId,
    question: question,
    options: options,
    answer: null,
    time: Date.now()
  };

  if (!state.chatSessions[state.currentChatId]) state.chatSessions[state.currentChatId] = [];
  state.chatSessions[state.currentChatId].push(packet);
  saveState();
  renderChatMessages();
  closeChoiceModal();

  // 梦角延迟 3-7 秒后回答
  const chatId = state.currentChatId;
  const delay = 3000 + Math.random() * 4000;

  setTimeout(() => {
    choiceDreamAnswer(packetId, chatId);
  }, delay);
}

function choiceDreamAnswer(packetId, chatId) {
  const msgs = state.chatSessions[chatId] || [];
  const packet = msgs.find(m => m.packetId === packetId);
  if (!packet || packet.answer) return;

  const dream = state.dreams.find(d => d.id === chatId);
  if (!dream) return;

  // 随机挑一个选项
  const pick = packet.options[Math.floor(Math.random() * packet.options.length)];
  packet.answer = pick;
  packet.answererName = dream.name;

  // 在聊天里加一条梦角的回复消息
  msgs.push({
    from: 'dream',
    type: 'text',
    text: pick,
    time: Date.now()
  });
  saveState();

  if (state.currentChatId === chatId && document.getElementById('pageChat').classList.contains('active')) {
    renderChatMessages();
  }
}

// ================= 智能返回功能 =================
function goBack() {
  // 如果有正在聊天的梦角，就回聊天界面
  try {
    if (state.dreams.length > 0) {
      if (!state.currentChatId || !state.dreams.some(d => d.id === state.currentChatId)) {
        state.currentChatId = state.dreams[0].id;
      }
      openChat(state.currentChatId);
    } else {
      // 没梦角也去聊天，反正刚才已经自动建了一个
      navigateTo('pageChat');
    }
  } catch (err) {
    console.error("进入聊天报错，已强行拦截:", err);
    navigateTo('pageChat');
  }
 }

// ================= 长按消息逻辑 =================
let pressTimer = null;
let pressTarget = null;
let pressStartX = 0;
let pressStartY = 0;

function attachLongPress() {
  const container = document.getElementById('chatMessageContainer');
  if (!container) return;

  function findMsgEl(el) {
    while (el && el !== container) {
      if (el.dataset && el.dataset.msgIndex !== undefined) return el;
      el = el.parentNode;
    }
    return null;
  }

  function onStart(e) {
    const el = findMsgEl(e.target);
    if (!el) return;
    const t = e.touches ? e.touches[0] : e;
    pressStartX = t.clientX;
    pressStartY = t.clientY;
    pressTarget = el;

    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => {
      if (!pressTarget) return;
      const idx = parseInt(pressTarget.dataset.msgIndex);
      showMsgMenu(idx, pressTarget);
      if (navigator.vibrate) navigator.vibrate(30);
    }, 500); // 500ms 触发长按
  }

  function onMove(e) {
    if (!pressTarget) return;
    const t = e.touches ? e.touches[0] : e;
    if (Math.abs(t.clientX - pressStartX) > 10 || Math.abs(t.clientY - pressStartY) > 10) {
      clearTimeout(pressTimer);
      pressTarget = null;
    }
  }

  function onEnd() {
    clearTimeout(pressTimer);
    pressTarget = null;
  }

  // 解除旧绑定，防止重复绑定
  container.onmousedown = onStart;
  container.ontouchstart = onStart;
  container.onmousemove = onMove;
  container.ontouchmove = onMove;
  container.onmouseup = onEnd;
  container.ontouchend = onEnd;
}

function showMsgMenu(index, el) {
  const m = state.chatSessions[state.currentChatId]?.[index];
  if (!m || m.from === 'system' || m.type === 'poke') return;

  const menu = document.getElementById('msgMenu');
  const mask = document.getElementById('msgMenuMask');

  let items = [];
  if (m.from === 'user') items.push({ label: '撤回', action: 'recall' });
  items.push({ label: '引用', action: 'quote' });
  items.push({ label: '收藏', action: 'favorite' });
  items.push({ label: '删除', action: 'delete' });

  menu.innerHTML = items.map(item => 
    `<button onclick="handleMsgAction('${item.action}','${index}')">${item.label}</button>`
  ).join('');

  // 计算位置
  menu.style.display = 'flex';
  menu.style.visibility = 'hidden';
  const menuW = menu.offsetWidth;
  const menuH = menu.offsetHeight;
  
  const bubbleEl = el.querySelector('.chat-bubble') || el;
  const rect = bubbleEl.getBoundingClientRect();
  
  // 相对于手机外壳定位
  const phoneRect = document.querySelector('.phone-container').getBoundingClientRect();
  let left = rect.left - phoneRect.left;
  let top = rect.top - phoneRect.top - menuH - 10;

  // 边界处理
  if (left < 10) left = 10;
  if (left + menuW > phoneRect.width - 10) left = phoneRect.width - menuW - 10;
  if (top < 10) top = rect.bottom - phoneRect.top + 10;

  menu.style.left = left + 'px';
  menu.style.top = top + 'px';
  menu.style.visibility = 'visible';

  mask.style.display = 'block';
  mask.onclick = hideMsgMenu;
}

function hideMsgMenu() {
  document.getElementById('msgMenu').style.display = 'none';
  document.getElementById('msgMenuMask').style.display = 'none';
}

function handleMsgAction(action, index) {
  const msgs = state.chatSessions[state.currentChatId];
  if (!msgs || !msgs[index]) return;
  const m = msgs[index];
  hideMsgMenu();

  if (action === 'recall') {
    if (m.from !== 'user') return;
    msgs[index] = { from: 'system', type: 'text', text: '「' + (state.profile.name || '我') + '」撤回了一条消息', time: Date.now() };
    saveState();
    renderChatMessages();
    showToast('已撤回');
  } 
  else if (action === 'quote') {
    const senderName = m.from === 'user' ? (state.profile.name || '我') : (state.dreams.find(d => d.id === state.currentChatId)?.name || '梦角');
    const quoteText = m.type === 'text' ? m.text : (m.type === 'sticker' || m.type === 'image' ? '[图片/表情]' : '卡片消息');
    
    // 👇 新增：如果是图片或表情包，把图片数据也存进去
    window.quoteData = { text: quoteText, senderName: senderName, msgId: index, type: m.type };
    if (m.type === 'sticker') window.quoteData.stickerData = m.stickerData;
    if (m.type === 'image') window.quoteData.imageData = m.imageData;

    document.getElementById('quotePreview').style.display = 'block';
    document.getElementById('quoteText').textContent = senderName + '：' + quoteText;
    document.getElementById('chatInput').focus();
  }
  else if (action === 'favorite') {
    if (!state.favorites) state.favorites = [];
    const senderName = m.from === 'user' ? (state.profile.name || '我') : (state.dreams.find(d => d.id === state.currentChatId)?.name || '梦角');
    state.favorites.push({
      id: 'fav_' + Date.now(),
      text: m.type === 'text' ? m.text : '[卡片/图片]',
      senderName: senderName,
      time: m.time || Date.now()
    });
    saveState();
    showToast('已收藏');
  }
  else if (action === 'delete') {
    msgs.splice(index, 1);
    saveState();
    renderChatMessages();
    showToast('已删除');
  }
}

function clearQuote() {
  window.quoteData = null;
  document.getElementById('quotePreview').style.display = 'none';
}

// ================= 收藏页面逻辑 =================
function renderFavoritesPage() {
  const container = document.getElementById('favoritesPageList');
  if (!container) return;

  // 👇 核心修复：加上这个变量的定义，防止报错白屏！
  const bSet = state.settings || {};
  const subColor = bSet.globalSubTextColor || '#b0b0b0';

  if (!state.favorites || state.favorites.length === 0) {
    // 👇 把单引号换成了反引号，让颜色能成功解析
    container.innerHTML = `<div style="text-align:center; color:${subColor}; padding:60px 20px; font-size:14px;">还没有收藏任何消息<br><span style="font-size:12px; margin-top:8px; display:block;">在聊天里长按消息即可收藏</span></div>`;
    return;
  }

  // 按时间倒序
  const sorted = state.favorites.slice().sort((a, b) => b.time - a.time);

  container.innerHTML = sorted.map(fav => {
    const t = new Date(fav.time);
    const dateStr = `${t.getMonth() + 1}月${t.getDate()}日 ${String(t.getHours()).padStart(2,'0')}:${String(t.getMinutes()).padStart(2,'0')}`;
    
    // 显示是谁收藏的
    const byWhom = fav.favBy ? `由 ${fav.favBy} 收藏` : '我收藏的';
    
    return `
      <div style="background:#fff; border-radius:12px; padding:16px; border:1px solid #e5e5ea; margin-bottom:12px; box-shadow:0 2px 8px rgba(0,0,0,0.02);">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
          <span style="font-size:14px; font-weight:600; color:#1d1d1f;">${fav.senderName}</span>
          <span style="font-size:11px; color:#b0b0b5;">${dateStr}</span>
        </div>
        <div style="font-size:15px; color:#333; line-height:1.5; word-break:break-word; margin-bottom:14px; padding-left:10px; border-left:3px solid #007aff;">
          ${fav.text}
        </div>
        <div style="display:flex; justify-content:space-between; align-items:center; border-top:1px solid #f0f0f5; padding-top:10px;">
          <span style="font-size:11px; color:${subColor};">${byWhom}</span>
          <span onclick="deleteFavorite('${fav.id}')" style="font-size:12px; color:#ff3b30; cursor:pointer; padding:4px 10px; background:rgba(255,59,48,0.08); border-radius:8px;">删除</span>
        </div>
      </div>
    `;
  }).join('');
}

function deleteFavorite(id) {
  if (!confirm('确定删除这条收藏吗？')) return;
  state.favorites = state.favorites.filter(f => f.id !== id);
  saveState();
  renderFavoritesPage(); // 重新渲染当前页面
  showToast('已删除');
}

// ================= 头像库逻辑 =================
let isAvatarEditMode = false;
let avatarSelectedIndices = [];

// 图片压缩
function compressAvatarImg(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = ev => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_SIZE = 300;
        let w = img.width, h = img.height;
        if (w > h) { if (w > MAX_SIZE) { h *= MAX_SIZE / w; w = MAX_SIZE; } }
        else { if (h > MAX_SIZE) { w *= MAX_SIZE / h; h = MAX_SIZE; } }
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = () => reject('图片加载失败');
      img.src = ev.target.result;
    };
    reader.onerror = () => reject('读取失败');
    reader.readAsDataURL(file);
  });
}

function renderAvatarLib() {
  if (!state.avatarLibrary) state.avatarLibrary = [];
  const grid = document.getElementById('avatarLibGrid');
  const editBtn = document.getElementById('avatarEditBtn');
  const editBar = document.getElementById('avatarEditBar');
  if (!grid) return;

  // 更新状态 UI
  editBtn.textContent = isAvatarEditMode ? '完成' : '编辑';
  editBtn.style.color = isAvatarEditMode ? 'var(--red)' : 'var(--blue)';
  editBar.style.display = isAvatarEditMode ? 'flex' : 'none';

  if (state.avatarLibrary.length === 0) {
    grid.innerHTML = '<div class="avatar-lib-empty">还没有头像<br>点右上角 + 导入一批图片吧</div>';
    return;
  }

  grid.innerHTML = state.avatarLibrary.map((img, i) => {
    const selected = avatarSelectedIndices.includes(i);
    return `
      <div class="avatar-lib-item ${selected ? 'selected' : ''}" onclick="avatarItemClick(${i})">
        <img src="${img}">
        ${isAvatarEditMode ? `<div class="avatar-lib-check ${selected ? 'checked' : ''}">${selected ? '✓' : ''}</div>` : ''}
      </div>
    `;
  }).join('');
}

function avatarItemClick(i) {
  if (isAvatarEditMode) {
    const pos = avatarSelectedIndices.indexOf(i);
    if (pos > -1) avatarSelectedIndices.splice(pos, 1);
    else avatarSelectedIndices.push(i);
    renderAvatarLib();
  } else {
    // 非编辑模式下，点击图片可做大图预览（可选功能，这里先留空）
    showToast('长按/点击右上角编辑管理头像');
  }
}

function toggleAvatarEdit() {
  isAvatarEditMode = !isAvatarEditMode;
  if (!isAvatarEditMode) avatarSelectedIndices = [];
  renderAvatarLib();
}

function avatarCancelEdit() {
  isAvatarEditMode = false;
  avatarSelectedIndices = [];
  renderAvatarLib();
}

function avatarSelectAll() {
  if (avatarSelectedIndices.length === state.avatarLibrary.length) {
    avatarSelectedIndices = [];
  } else {
    avatarSelectedIndices = state.avatarLibrary.map((_, i) => i);
  }
  renderAvatarLib();
}

function avatarDeleteSelected() {
  if (avatarSelectedIndices.length === 0) return showToast('请先选择头像');
  if (!confirm(`确定删除选中的 ${avatarSelectedIndices.length} 张头像吗？`)) return;

  // 从大到小删，防止索引错乱
  const sorted = [...avatarSelectedIndices].sort((a, b) => b - a);
  sorted.forEach(i => state.avatarLibrary.splice(i, 1));
  
  avatarSelectedIndices = [];
  saveState();
  renderAvatarLib();
  showToast('已删除');
}

function openAvatarImport() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.multiple = true;
  input.onchange = e => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    
    showToast(`正在处理 ${files.length} 张图片...`);
    const promises = [];
    for (let i = 0; i < files.length; i++) {
      promises.push(compressAvatarImg(files[i]));
    }
    
    Promise.all(promises).then(results => {
      if (!state.avatarLibrary) state.avatarLibrary = [];
      results.forEach(r => {
        if (r) state.avatarLibrary.push(r);
      });
      saveState();
      renderAvatarLib();
      showToast(`成功导入 ${results.length} 张头像`);
    }).catch(err => {
      showToast('部分图片导入失败');
    });
  };
  input.click();
}

// ================= 梦角主动换头像系统 =================
function checkAvatarRandomChange() {
  if (!state.avatarLibrary || state.avatarLibrary.length === 0) return;
  if (!state.dreams || state.dreams.length === 0) return;

  const now = Date.now();
  const last = state.lastAvatarScan || 0;
  const THREE_HOURS = 3 * 60 * 60 * 1000;
  if (now - last < THREE_HOURS) return;

  state.lastAvatarScan = now;
  saveState();

  if (Math.random() > 0.30) return;

  const dreamA = state.dreams[Math.floor(Math.random() * state.dreams.length)];
  const newImg = state.avatarLibrary[Math.floor(Math.random() * state.avatarLibrary.length)];

  const roll = Math.random();

  if (state.dreams.length >= 2) {
    if (roll < 0.33) {
      dreamA.avatar = newImg;
      // 悄悄在聊天记录里留小字
      addAvatarSystemMsg(dreamA.id, `「${dreamA.name}」为自己更换了头像`);
    } else if (roll < 0.66) {
      state.profile.avatar = newImg;
      addAvatarSystemMsg(dreamA.id, `「${dreamA.name}」为${state.profile.name || '你'}更换了头像`);
      try { renderDiaryCover(); } catch(e) {}
      try { loadProfileForm(); } catch(e) {}
    } else {
      const otherDreams = state.dreams.filter(d => d.id !== dreamA.id);
      const dreamB = otherDreams[Math.floor(Math.random() * otherDreams.length)];
      dreamB.avatar = newImg;
      
      // 两人聊天记录里都留小字
      addAvatarSystemMsg(dreamA.id, `「${dreamA.name}」为「${dreamB.name}」更换了头像`);
      addAvatarSystemMsg(dreamB.id, `「${dreamA.name}」为「${dreamB.name}」更换了头像`);
    }
  } else {
    if (roll < 0.5) {
      dreamA.avatar = newImg;
      addAvatarSystemMsg(dreamA.id, `「${dreamA.name}」为自己更换了头像`);
    } else {
      state.profile.avatar = newImg;
      addAvatarSystemMsg(dreamA.id, `「${dreamA.name}」为${state.profile.name || '你'}更换了头像`);
      try { renderDiaryCover(); } catch(e) {}
      try { loadProfileForm(); } catch(e) {}
    }
  }

  saveState();
  renderAll(); 
  if (state.currentChatId) renderChatMessages(); 
  renderContacts(); 
}

function addAvatarSystemMsg(chatId, text) {
  if (!state.chatSessions[chatId]) state.chatSessions[chatId] = [];
  
  // 插入系统小字
  state.chatSessions[chatId].push({ from: 'system', type: 'text', text: text, time: Date.now() });
  saveState();
  
  // 如果你刚好在这个聊天里，就刷新屏幕，让你看到那行小字
  if (state.currentChatId === chatId && document.getElementById('pageChat').classList.contains('active')) {
    renderChatMessages();
  }
}

setInterval(checkAvatarRandomChange, 10 * 60 * 1000);
setTimeout(checkAvatarRandomChange, 5000);

// ================= 美化核心逻辑 =================
function initBeautifyPage() {
  if (!state.settings) state.settings = {};
  const s = state.settings;

  // 基础字段
  document.getElementById('globalFontSize').value = s.fontSize || 14;
  document.getElementById('fontSizeLabel').textContent = s.fontSize || 14;
  document.getElementById('globalBubbleStyle').value = s.globalBubbleStyle || 'default';
  
  // 颜色字段（加上了严格的空值判断，防止导入数据引发崩溃）
  document.getElementById('globalSubTextColor').value = s.globalSubTextColor || '#b0b0b0';
  document.getElementById('sendBtnColor').value = s.sendBtnColor || '#007aff';
  document.getElementById('iconColor').value = s.iconColor || '#666666';
  
  if (s.globalBubbleUser) document.getElementById('globalBubbleUserColor').value = s.globalBubbleUser;
  if (s.globalBubbleDream) document.getElementById('globalBubbleDreamColor').value = s.globalBubbleDream;
  if (s.globalFontColor) document.getElementById('globalFontColor').value = s.globalFontColor;
  
  // 透明度
  const topOp = s.topBarOpacity !== undefined ? s.topBarOpacity : 100;
  document.getElementById('topBarOpacity').value = topOp;
  document.getElementById('topBarOpacityLabel').textContent = topOp;
  const botOp = s.bottomBarOpacity !== undefined ? s.bottomBarOpacity : 100;
  document.getElementById('bottomBarOpacity').value = botOp;
  document.getElementById('bottomBarOpacityLabel').textContent = botOp;
  
  // 自定义CSS
  document.getElementById('globalChatCSS').value = s.globalChatCSS || '';
}

function saveBeautifySettings() {
  if (!state.settings) state.settings = {};
  
  // 读取所有值
  state.settings.fontSize = parseInt(document.getElementById('globalFontSize').value);
  state.settings.globalBubbleStyle = document.getElementById('globalBubbleStyle').value;
  state.settings.globalSubTextColor = document.getElementById('globalSubTextColor').value;
  state.settings.sendBtnColor = document.getElementById('sendBtnColor').value;
  state.settings.iconColor = document.getElementById('iconColor').value;
  state.settings.globalBubbleUser = document.getElementById('globalBubbleUserColor').value;
  state.settings.globalBubbleDream = document.getElementById('globalBubbleDreamColor').value;
  state.settings.globalFontColor = document.getElementById('globalFontColor').value;
  state.settings.globalChatCSS = document.getElementById('globalChatCSS').value;
  state.settings.topBarOpacity = parseInt(document.getElementById('topBarOpacity').value);
  state.settings.bottomBarOpacity = parseInt(document.getElementById('bottomBarOpacity').value);
  
  saveState();
  applyBeautifySettings();
  renderChatMessages();
  showToast('美化设置已保存');
}

function resetBeautifySettings() {
  if (!state.settings) return;
  state.settings.fontSize = 14;
  state.settings.globalBubbleStyle = 'default';
  state.settings.globalBubbleUser = null;
  state.settings.globalBubbleDream = null;
  state.settings.globalFontColor = null;
  state.settings.globalChatCSS = null;
  state.settings.globalWallpaper = null;
  
  saveState();
  initBeautifyPage();
  applyBeautifySettings();
  renderChatMessages();
  showToast('已恢复默认');
}

// 壁纸控制
function handleGlobalWallpaper(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    if (!state.settings) state.settings = {};
    state.settings.globalWallpaper = ev.target.result;
    saveState();
    applyBeautifySettings();
    showToast('全局壁纸已更新');
  };
  reader.readAsDataURL(file);
}

function resetGlobalWallpaper() {
  if (!state.settings) state.settings = {};
  state.settings.globalWallpaper = null;
  saveState();
  applyBeautifySettings();
  showToast('已清除壁纸');
}

// 颜色清除
function resetGlobalBubbleUser() { state.settings.globalBubbleUser = null; saveState(); initBeautifyPage(); renderChatMessages(); }
function resetGlobalBubbleDream() { state.settings.globalBubbleDream = null; saveState(); initBeautifyPage(); renderChatMessages(); }
function resetGlobalFontColor() { state.settings.globalFontColor = null; saveState(); initBeautifyPage(); renderChatMessages(); }
function resetGlobalChatCSS() { 
  if (!state.settings) return;
  state.settings.globalChatCSS = null; 
  document.getElementById('globalChatCSS').value = ''; // 👈 核心修复：清空输入框里的字
  saveState(); 
  initBeautifyPage(); 
  applyBeautifySettings(); 
  renderChatMessages(); 
  showToast('已清除全局 CSS');
}

// 应用全局样式（字体大小、壁纸、全局CSS）
function applyBeautifySettings() {
  if (!state.settings) return;
  
    // 1. 全局字体大小（安全版）
    const size = state.settings.fontSize || 14;
  document.body.style.fontSize = size + 'px'; 

  // 👇 新增：强制覆盖所有元素的字体大小
  let fontStyle = document.getElementById('globalFontStyle');
  if (!fontStyle) {
    fontStyle = document.createElement('style');
    fontStyle.id = 'globalFontStyle';
    document.head.appendChild(fontStyle);
  }
  fontStyle.innerHTML = `
    body, .chat-bubble, input, textarea, .page-header h2, .avatar-name, #chatMessageContainer span, #chatMessageContainer div { 
      font-size: ${size}px !important; 
      font-family: sans-serif !important; 
    }
  `;

  // 2. 聊天背景壁纸（铺满整个手机底层，让顶栏和底栏也能透出来）
  const phoneContainer = document.querySelector('.phone-container');
  const chatPage = document.getElementById('pageChat');
  const msgContainer = document.getElementById('chatMessageContainer');
  
  if (phoneContainer) {
    if (state.settings.globalWallpaper) {
      phoneContainer.style.backgroundImage = `url(${state.settings.globalWallpaper})`;
      phoneContainer.style.backgroundSize = 'cover';
      phoneContainer.style.backgroundPosition = 'center';
    } else {
      phoneContainer.style.backgroundImage = '';
      phoneContainer.style.background = 'var(--bg)';
    }
  }

  if (chatPage && msgContainer) {
    // 聊天页和消息容器始终透明，让底部的壁纸透上来
    chatPage.style.background = 'transparent';
    msgContainer.style.background = 'transparent';
  }

  // 3. 全局自定义 CSS 注入
  let styleTag = document.getElementById('customBeautifyCSS');
  if (!styleTag) {
    styleTag = document.createElement('style');
    styleTag.id = 'customBeautifyCSS';
    document.head.appendChild(styleTag);
  }
  // 👇 核心修复：让你的 CSS 拥有最高优先级
  styleTag.innerHTML = state.settings.globalChatCSS || '';

    // 👇 强行覆盖系统小字颜色（防锁死）
  let sysStyle = document.getElementById('globalSysStyle');
  if (!sysStyle) {
    sysStyle = document.createElement('style');
    sysStyle.id = 'globalSysStyle';
    document.head.appendChild(sysStyle);
  }
  const targetSubColor = state.settings.globalSubTextColor || '#b0b0b0';
  sysStyle.innerHTML = `
    .sys-sub-text, .sys-time-text { color: ${targetSubColor} !important; }
  `;

    // 发送按钮颜色
  const sendBtn = document.querySelector('.btn-send');
  if (sendBtn) sendBtn.style.background = state.settings.sendBtnColor || '#007aff';

  // 顶部图标颜色
  const icons = document.querySelectorAll('.nav-icon');
    // 👇 让顶部头像下面的小字也跟随“小字颜色”
  const subColorVal = state.settings.globalSubTextColor || '#b0b0b0';
  document.querySelectorAll('.avatar-name').forEach(el => {
    el.style.color = subColorVal;
  });
  icons.forEach(icon => { icon.style.color = state.settings.iconColor || '#666'; });

      // 顶部、底部半透明（加入毛玻璃效果，让透明更真实）
  const topBar = document.querySelector('.top-bar');
  if (topBar) {
    const topOp = state.settings.topBarOpacity !== undefined ? state.settings.topBarOpacity : 100;
    // 如果透明度是 0，背景全透明，剩下毛玻璃
    topBar.style.background = `rgba(255, 255, 255, ${topOp / 100})`;
    topBar.style.backdropFilter = 'blur(20px)'; // 👈 核心：毛玻璃
    topBar.style.webkitBackdropFilter = 'blur(20px)';
  }
  
    const bottomBar = document.getElementById('bottomBar');
  const botOp = state.settings.bottomBarOpacity !== undefined ? state.settings.bottomBarOpacity : 100;
  const botRatio = botOp / 100;

  if (bottomBar) {
    // 底部栏底色也改成半透明磨砂，避免变成纯白底板挡住壁纸
    bottomBar.style.background = `rgba(255, 255, 255, ${botRatio * 0.35})`;
    bottomBar.style.backdropFilter = 'blur(20px) saturate(180%)';
    bottomBar.style.webkitBackdropFilter = 'blur(20px) saturate(180%)';
  }

  // 动态注入：输入框、加号按钮跟随底部透明度；加号面板始终磨砂半透明
  let bottomGlassStyle = document.getElementById('bottomGlassStyle');
  if (!bottomGlassStyle) {
    bottomGlassStyle = document.createElement('style');
    bottomGlassStyle.id = 'bottomGlassStyle';
    document.head.appendChild(bottomGlassStyle);
  }

  const inputAlpha = (botRatio * 0.65).toFixed(2);
  bottomGlassStyle.innerHTML = `
    /* 输入框和加号按钮：跟随美化里的底部栏不透明度，且为磨砂半透明 */
    #bottomBar #chatInput,
    #bottomBar .input-box,
    #bottomBar #chatPlusBtn {
      background: rgba(255, 255, 255, ${inputAlpha}) !important;
      backdrop-filter: blur(16px) saturate(180%) !important;
      -webkit-backdrop-filter: blur(16px) saturate(180%) !important;
      border: 1px solid rgba(255, 255, 255, ${Math.min(1, Number(inputAlpha) + 0.18)}) !important;
    }
    #bottomBar {
  border-top: none !important;
  box-shadow: none !important;
}

          bottomGlassStyle.innerHTML = `
    /* 输入框和加号按钮：跟随底部栏不透明度，纯透明模糊，不加白底 */
    #bottomBar #chatInput,
    #bottomBar .input-box,
    #bottomBar #chatPlusBtn {
      background: rgba(0, 0, 0, ${inputAlpha}) !important;
      backdrop-filter: blur(18px) !important;
      -webkit-backdrop-filter: blur(18px) !important;
      border: 1px solid rgba(0, 0, 0, 0.25) !important;
    }

    #bottomBar {
      border-top: none !important;
      box-shadow: none !important;
    }

    /* 加号面板：纯透明磨砂，零白色 */
    #actionMenuPanel {
      background: transparent !important;
      backdrop-filter: blur(30px) !important;
      -webkit-backdrop-filter: blur(30px) !important;
      border-top: none !important;
      box-shadow: none !important;
      isolation: isolate;
    }

    /* 功能按钮：比透明面板更不透明一点，用深色半透明凸显，不要白色 */
    #actionMenuPanel div[style*="background:#fff"],
    #actionMenuPanel div[style*="background: #fff"] {
      background: rgba(0, 0, 0, 0.24) !important;
      backdrop-filter: blur(12px) !important;
      -webkit-backdrop-filter: blur(12px) !important;
      border: 1px solid rgba(0, 0, 0, 0.3) !important;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25) !important;
    }

    /* 面板里的图标和文字改浅色，否则深色透明底上看不见 */
    #actionMenuPanel svg {
      stroke: rgba(230, 230, 230, 0.9) !important;
    }
    #actionMenuPanel div[style*="font-size:11px"] {
      color: rgba(220, 220, 220, 0.85) !important;
    }

    /* 表情包、拍一拍面板也去掉白色，纯透明模糊 */
    #chatStickerPanel,
    #pokePanel {
      background: transparent !important;
      backdrop-filter: blur(30px) !important;
      -webkit-backdrop-filter: blur(30px) !important;
    }
    #pokeListContainer div[style*="background:#fff"] {
      background: rgba(0, 0, 0, 0.24) !important;
      backdrop-filter: blur(12px) !important;
      border: 1px solid rgba(0, 0, 0, 0.3) !important;
    }
  `;

  // 强制覆盖系统小字的颜色（防导入数据锁死）
  let sysColorStyle = document.getElementById('sysColorForce');
  if (!sysColorStyle) {
    sysColorStyle = document.createElement('style');
    sysColorStyle.id = 'sysColorForce';
    document.head.appendChild(sysColorStyle);
  }
  sysColorStyle.innerHTML = `.sys-sub-text, .sys-time-text, .avatar-name { color: ${state.settings.globalSubTextColor || '#b0b0b0'} !important; }`;

}

// 启动时应用一次
setTimeout(applyBeautifySettings, 500); 

// ================= 梦角状态池逻辑 =================
window._tempStatuses = [];
window._dreamStatusCollapsed = true;

function toggleDreamStatusCollapse() {
  window._dreamStatusCollapsed = !window._dreamStatusCollapsed;
  const body = document.getElementById('dreamStatusBody');
  const arrow = document.getElementById('dreamStatusArrow');
  if (body) body.style.display = window._dreamStatusCollapsed ? 'none' : 'block';
  if (arrow) arrow.style.transform = window._dreamStatusCollapsed ? '' : 'rotate(180deg)';
}

function renderDreamStatusList() {
  const list = document.getElementById('dreamStatusList');
  const cntEl = document.getElementById('dreamStatusCount');
  if (!list) return;
  
  if (cntEl) cntEl.textContent = window._tempStatuses.length;

  const body = document.getElementById('dreamStatusBody');
  const arrow = document.getElementById('dreamStatusArrow');
  if (body) body.style.display = window._dreamStatusCollapsed ? 'none' : 'block';
  if (arrow) arrow.style.transform = window._dreamStatusCollapsed ? '' : 'rotate(180deg)';

  if (window._tempStatuses.length === 0) {
    list.innerHTML = '<div style="font-size:12px;color:var(--gray);padding:6px 0;">还没有状态，添加一条试试</div>';
    return;
  }
  
  // 查找当前梦角正在用的状态
  let currentS = '';
  if (state.currentEditDreamId) {
    const d = state.dreams.find(x => x.id === state.currentEditDreamId);
    if (d && d.currentStatus) currentS = d.currentStatus;
  }

  list.innerHTML = window._tempStatuses.map((s, i) => {
    const isCurrent = (currentS === s);
    return `<div style="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:${isCurrent ? 'rgba(0,122,255,0.08)' : 'rgba(0,0,0,0.03)'};border-radius:10px;">
      <span style="font-size:13px;color:var(--text);">${s} ${isCurrent ? '<span style="color:var(--blue);font-size:11px;">(当前)</span>' : ''}</span>
      <span onclick="deleteDreamStatus(${i})" style="color:var(--red);cursor:pointer;font-size:16px;padding:0 4px;">×</span>
    </div>`;
  }).join('');
}

function addDreamStatus() {
  const input = document.getElementById('newStatusInput');
  const val = (input.value || '').trim();
  if (!val) return;
  if (window._tempStatuses.includes(val)) return showToast('该状态已存在');
  window._tempStatuses.push(val);
  input.value = '';
  renderDreamStatusList();
}

function batchAddDreamStatus() {
  const raw = prompt('批量添加状态，每行一个：');
  if (!raw) return;
  const lines = raw.split('\n').map(s => s.trim()).filter(s => s);
  if (lines.length === 0) return;
  let added = 0;
  lines.forEach(l => {
    if (!window._tempStatuses.includes(l)) {
      window._tempStatuses.push(l);
      added++;
    }
  });
  renderDreamStatusList();
  showToast(`已添加 ${added} 条`);
}

function deleteDreamStatus(i) {
  window._tempStatuses.splice(i, 1);
  renderDreamStatusList();
}

// ================= 定时随机切换状态 =================
function tickDreamStatus() {
  if (!state.dreams || state.dreams.length === 0) return;
  const now = Date.now();
  let changed = false;

  state.dreams.forEach(function(d) {
    if (!d.statuses || d.statuses.length === 0) return;
    
    // 如果当前没有状态，或者超过 1 小时没换，就有 50% 概率换一个
    if (!d.currentStatus) {
      d.currentStatus = d.statuses[Math.floor(Math.random() * d.statuses.length)];
      changed = true;
    }
    
    const last = d.statusUpdateAt || 0;
    if (now - last > 60 * 60 * 1000) {
      d.statusUpdateAt = now;
      if (Math.random() < 0.5) {
        d.currentStatus = d.statuses[Math.floor(Math.random() * d.statuses.length)];
        changed = true;
      }
    }
  });

  if (changed) {
    saveState();
    renderAll();
    if (state.currentChatId) renderChatMessages();
  }
}
// 每 5 分钟检查一次状态
setInterval(tickDreamStatus, 5 * 60 * 1000);

function resetGlobalSubTextColor() { state.settings.globalSubTextColor = null; saveState(); initBeautifyPage(); renderChatMessages(); }
function resetSendBtnColor() { state.settings.sendBtnColor = null; saveState(); initBeautifyPage(); applyBeautifySettings(); }
function resetIconColor() { state.settings.iconColor = null; saveState(); initBeautifyPage(); applyBeautifySettings(); }

// ================= 设置页与聊天设置 =================
function toggleChatSetting(key) {
  if (!state.settings) state.settings = {};
  state.settings[key] = !state.settings[key];
  saveState();
  initChatSettingPage();
}

function saveNumSetting(key, val) {
  if (!state.settings) state.settings = {};
  let v = parseInt(val) || 0;
  if (key === 'replyMinSec' && v < 0) v = 0;
  if (key === 'replyMaxSec' && v < v) v = 1;
  if (key === 'cardJoinMin' && v < 1) v = 1;
  if (key === 'cardJoinMax' && v < 1) v = 1;
  
  if (key === 'autoMessageMin') {
    state.settings.autoMessageDelay = v * 60000; 
  } else {
    state.settings[key] = v;
  }
  saveState();
}

function initChatSettingPage() {
  if (!state.settings) state.settings = {};
  const s = state.settings;
  
  // 设置 Toggle 状态
  document.getElementById('emotionToggle').classList.toggle('on', s.emotionEnabled !== false);
  document.getElementById('cutToggle').classList.toggle('on', s.cutEnabled !== false);
  document.getElementById('trueCutToggle').classList.toggle('on', s.trueCutEnabled !== false);
  document.getElementById('punctToggle').classList.toggle('on', s.punctEnabled !== false);
  document.getElementById('intentToggle').classList.toggle('on', s.intentEnabled !== false);
  document.getElementById('cardJoinToggle').classList.toggle('on', !!s.cardJoinEnabled);
  document.getElementById('dreamQuoteToggle').classList.toggle('on', s.dreamQuoteEnabled !== false);
  document.getElementById('advancedQuoteToggle').classList.toggle('on', s.advancedQuoteEnabled !== false);

  // 填入数字
  if (document.getElementById('replyMinSec')) document.getElementById('replyMinSec').value = s.replyMinSec != null ? s.replyMinSec : 3;
  if (document.getElementById('replyMaxSec')) document.getElementById('replyMaxSec').value = s.replyMaxSec != null ? s.replyMaxSec : 7;
  if (document.getElementById('autoMessageMin')) document.getElementById('autoMessageMin').value = s.autoMessageDelay ? Math.round(s.autoMessageDelay / 60000) : 0;
  if (document.getElementById('cardJoinMin')) document.getElementById('cardJoinMin').value = s.cardJoinMin || 1;
  if (document.getElementById('cardJoinMax')) document.getElementById('cardJoinMax').value = s.cardJoinMax || 3;
}

// ================= 推送与备份功能 =================
function togglePush() {
  if (!state.settings) state.settings = {};
  
  // 如果当前是关闭状态，点击则尝试开启
  if (!state.settings.pushEnabled) {
    if (!("Notification" in window)) {
      return alert('❌ 您的浏览器不支持网页通知！');
    }
    
    // 强行向浏览器申请权限（关键！）
    Notification.requestPermission().then(perm => {
      if (perm === 'granted') {
        state.settings.pushEnabled = true;
        document.getElementById('pushToggle').classList.add('on');
        saveState();
        
        // 强行唤醒 Service Worker 并发送测试通知
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.ready.then(function(reg) {
            reg.showNotification("✅ 推送已开启", {
              body: "如果你在通知栏看到了这条消息，说明通道彻底打通了！",
              icon: "./icon.png", // 使用你网站根目录的图标
              badge: "./icon.png",
              vibrate: [200, 100, 200]
            });
          }).catch(err => {
            alert("Service Worker 还没准备好，请刷新页面后再试。");
          });
        } else {
          alert("❌ 你的浏览器不支持后台通知，请使用 Edge 或 Chrome。");
        }
      } else {
        alert('❌ 授权失败！\n\n如果你之前点过“拒绝”，请点击浏览器地址栏的【锁头图标】，把“通知”手动改成“允许”，然后再试一次。');
      }
    });
  } 
  // 如果当前是开启状态，点击则关闭
  else {
    state.settings.pushEnabled = false;
    document.getElementById('pushToggle').classList.remove('on');
    saveState();
    alert('已关闭后台推送');
  }
}

function backupData() {
  const data = JSON.stringify(state);
  const blob = new Blob([data], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = '四叶草_备份_' + new Date().toISOString().slice(0,10) + '.json';
  a.click();
  
  // 👇 增加判断：如果是 APP 环境，就不弹网页的 Toast 了，因为手机会弹微信分享
  if (typeof AndroidBridge !== 'undefined') {
     // 交给 Android 原生处理，不显示网页提示
  } else {
     showToast('数据已备份');
  }
}

function restoreData(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      let data = JSON.parse(ev.target.result);

      // 补全所有必要字段（防止 null 崩溃）
      if (!data.dreams || !Array.isArray(data.dreams)) data.dreams = [];
      if (!data.stickerGroups || !Array.isArray(data.stickerGroups)) data.stickerGroups = [];
      if (!data.cards || !Array.isArray(data.cards)) data.cards = [];
      if (!data.chatSessions || typeof data.chatSessions !== 'object') data.chatSessions = {};
      if (!data.categories || !Array.isArray(data.categories)) data.categories = [{ id: 'default', name: '默认' }];
      if (!data.profile || typeof data.profile !== 'object') data.profile = { name: '我', avatar: '' };
      if (!data.settings || typeof data.settings !== 'object') data.settings = {};
      if (!data.pokes || !Array.isArray(data.pokes)) data.pokes = ["拍了拍对方", "戳了戳脸颊"];
      if (!data.schedules || !Array.isArray(data.schedules)) data.schedules = [];
      if (!data.mails || !Array.isArray(data.mails)) data.mails = [];
      if (!data.diaries || !Array.isArray(data.diaries)) data.diaries = [];

      state = Object.assign(state, data);

      if (state.dreams.length > 0) {
        state.currentChatId = state.dreams[0].id;
      }

      // ===== 删除了所有 alert 警告，直接静默保存 =====
      const dataStr = JSON.stringify(state);
      
      localforage.setItem('myAppState', JSON.parse(dataStr))
        .then(() => {
          showToast('✅ 恢复成功，正在进入聊天...');
          setTimeout(() => location.reload(), 800);
        })
        .catch(err => {
          console.error('❌ 保存失败:', err);
          // 如果真失败了，用网页内置的小黑条提示，不用原生弹窗
          showToast('❌ 导入失败：存储空间不足或未开启大容量模式');
        });

    } catch (err) {
      console.error('解析失败:', err);
      showToast('文件格式错误：' + err.message);
    }
  };
  reader.readAsText(file);
  e.target.value = '';
}
function clearAllData() {
  if (!confirm('确定要清除所有数据吗？不可撤销！')) return;

  // 1. 先清空内存，防止定时器又把数据存回去
  state = {}; 
  if (window._replyTimers) {
    window._replyTimers.forEach(clearTimeout);
    window._replyTimers = [];
  }

  // 2. 清空本地基础存储
  localStorage.clear();
  sessionStorage.clear();

  // 3. 暴力清理 localforage 和 IndexedDB 数据库
  if (typeof localforage !== 'undefined') {
    localforage.clear().finally(() => {
      // 彻底删掉底层 IndexedDB 数据库（你的配置名叫 'MyNewApp'）
      if (window.indexedDB) {
        indexedDB.deleteDatabase('MyNewApp');
        indexedDB.deleteDatabase('localforage');
      }
      // 强制刷新页面（true 代表绕过缓存）
      location.reload(true); 
    });
  } else {
    // 如果 localforage 库没加载出来，直接删库并刷新
    if (window.indexedDB) {
      indexedDB.deleteDatabase('MyNewApp');
      indexedDB.deleteDatabase('localforage');
    }
    location.reload(true);
  }
}

// ================= 主动找我定时器 =================
// ================= 跨梦角主动发消息与通知 =================
function checkAutoMessage() {
  if (!state.settings || !state.settings.autoMessageDelay) return;
  var threshold = parseInt(state.settings.autoMessageDelay);
  if (!threshold || threshold <= 0) return;
  if (!state.dreams || state.dreams.length === 0) return;
  if (!state.lastActivityAt) state.lastActivityAt = {};

  var now = Date.now();
  var candidates = [];
  
  state.dreams.forEach(function(d) {
    var lastAt = state.lastActivityAt[d.id] || 0;
    if (now - lastAt >= threshold) candidates.push(d);
  });
  
  if (candidates.length === 0) return;

  var picked = candidates[Math.floor(Math.random() * candidates.length)];
  
    var usableCards = getUsableCards(picked.id);
  var text = usableCards.length > 0 ? usableCards[Math.floor(Math.random() * usableCards.length)].text : '你在忙吗？';
  
    // 👇 加入随机情绪标签
  var emotions = ['开心', '难过', '激动', '平静', '疲惫', '想念', '感动', '心慌', '生气', '冷静', '无聊', '焦虑', '兴奋', '害羞', '期待', '幸福', '孤单'];
  var randomEmotion = emotions[Math.floor(Math.random() * emotions.length)];

  // 👇 新增：加入交流意图标签
  var intents = ['不想说话', '想和你聊聊', '逃避话题', '不知道说什么', '词穷了', '喜欢这个话题', '不太感兴趣', '商量一下', '随便说说', '感觉尴尬', '冷淡', '继续这个话题', '很感兴趣', '不得不离开', '想要结束话题', '不想结束', '热火朝天', '迷恋这个话题', '渴望亲密', '想要陪伴', '想要独处'];
  var randomIntent = intents[Math.floor(Math.random() * intents.length)];

  if (!state.chatSessions[picked.id]) state.chatSessions[picked.id] = [];
  state.chatSessions[picked.id].push({
    from: 'dream',
    type: 'text',
    text: text,
    emotion: state.settings.emotionEnabled !== false ? randomEmotion : null, // 受开关控制
    intent: state.settings.intentEnabled !== false ? randomIntent : null, // 👈 受开关控制
    time: now,
    status: 'unread'
  });
  
  state.lastActivityAt[picked.id] = now;
  saveState();

  if (state.currentChatId === picked.id && document.getElementById('pageChat').classList.contains('active')) {
    renderChatMessages();
  }
  try { renderAll(); } catch(e){}

    // 👇 核心修复：必须网页在前台（没息屏、没切后台）且在这个梦角的聊天页，才不弹通知
  var isViewingThisChat = (document.visibilityState === 'visible' && document.getElementById('pageChat').classList.contains('active') && state.currentChatId === picked.id);
  
      // 👇 删掉了所有限制，只要发消息就弹通知
  try { sendNotification(picked.name, text); } catch(e){}
  if (state.settings && state.settings.pushEnabled && "Notification" in window && Notification.permission === "granted") {
    pushNotification(picked.name, text, picked.avatar);
  }
}

// 封装系统通知，万无一失
function sendNotification(title, body) {
  if (!state.settings || !state.settings.pushEnabled) return;
  if (!("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  try {
    var n = new Notification(title, {
      body: body,
      tag: 'dream-msg-' + Date.now(), // 避免通知被覆盖
      requireInteraction: false
    });
    setTimeout(n.close.bind(n), 5000); // 5秒后自动消失
  } catch (e) {
    console.log('通知弹窗失败', e);
  }
}

// 启动定时器（每 30 秒检查一次）
setInterval(checkAutoMessage, 30 * 1000);

// ================= 单聊专属设置逻辑 =================
function initChatSettingsPage() {
  if (!state.currentChatId) return;
  
  if (!state.mutedChats) state.mutedChats = [];
  const isMuted = state.mutedChats.includes(state.currentChatId);
  document.getElementById('muteTogglePrivate').classList.toggle('on', isMuted);

  if (!state.chatSettingsMap) state.chatSettingsMap = {};
  const cs = state.chatSettingsMap[state.currentChatId] || {};
  document.getElementById('readNoReplyTogglePrivate').classList.toggle('on', !!cs.readNoReply);

  if (!state.chatCustomStyles) state.chatCustomStyles = {};
  document.getElementById('chatSpecificCSS').value = state.chatCustomStyles[state.currentChatId] || '';
}

function toggleMuteCurrentChat() {
  if (!state.mutedChats) state.mutedChats = [];
  const idx = state.mutedChats.indexOf(state.currentChatId);
  const toggle = document.getElementById('muteTogglePrivate');
  
  if (idx > -1) {
    state.mutedChats.splice(idx, 1);
    toggle.classList.remove('on');
    showToast('已取消免打扰');
  } else {
    state.mutedChats.push(state.currentChatId);
    toggle.classList.add('on');
    showToast('已开启免打扰');
  }
  saveState();
}

function toggleReadNoReply() {
  if (!state.chatSettingsMap) state.chatSettingsMap = {};
  if (!state.chatSettingsMap[state.currentChatId]) state.chatSettingsMap[state.currentChatId] = {};
  const cs = state.chatSettingsMap[state.currentChatId];
  
  cs.readNoReply = !cs.readNoReply;
  document.getElementById('readNoReplyTogglePrivate').classList.toggle('on', cs.readNoReply);
  saveState();
  showToast(cs.readNoReply ? '已开启已读不回' : '已关闭已读不回');
}

function saveChatSettings() {
  if (!state.chatCustomStyles) state.chatCustomStyles = {};
  state.chatCustomStyles[state.currentChatId] = document.getElementById('chatSpecificCSS').value;
  saveState();
  showToast('聊天设置已保存');
  renderChatMessages();
  navigateTo('pageChat');
}

function confirmClearChat() {
  if (!confirm('确定要清空和TA的聊天记录吗？此操作不可恢复！')) return;
  state.chatSessions[state.currentChatId] = [];
  saveState();
  showToast('聊天记录已清空');
  renderChatMessages();
  navigateTo('pageChat');
}

// ================= 信箱系统 =================
let currentMailTab = 'inbox';

function genDeliverTime() {
  // 10 ~ 48 小时随机
  const h = 10 + Math.random() * 38;
  return Date.now() + h * 3600 * 1000;
}

function switchMailTab(tab) {
  currentMailTab = tab;
  const inbox = document.getElementById('mailTabInbox');
  const outbox = document.getElementById('mailTabOutbox');
  
  if (tab === 'inbox') {
    inbox.style.color = 'var(--blue)'; inbox.style.borderBottom = '2px solid var(--blue)';
    outbox.style.color = 'var(--gray)'; outbox.style.borderBottom = '2px solid transparent';
  } else {
    outbox.style.color = 'var(--blue)'; outbox.style.borderBottom = '2px solid var(--blue)';
    inbox.style.color = 'var(--gray)'; inbox.style.borderBottom = '2px solid transparent';
  }
  renderMailList();
}

function renderMailList() {
  const list = document.getElementById('mailList');
  if (!list) return;
  if (!state.mails) state.mails = [];

  const filtered = state.mails.filter(m => {
    if (currentMailTab === 'inbox') return m.from !== 'user';
    else return m.from === 'user';
  }).sort((a, b) => b.sentAt - a.sentAt);

  if (filtered.length === 0) {
    list.innerHTML = `<div style="text-align:center; color:#999; padding:50px 20px; font-size:14px;">${currentMailTab === 'inbox' ? '还没有收到信' : '还没有寄出过信'}</div>`;
    return;
  }

  list.innerHTML = filtered.map(m => {
    const t = new Date(m.sentAt);
    const timeStr = `${t.getMonth()+1}/${t.getDate()} ${String(t.getHours()).padStart(2,'0')}:${String(t.getMinutes()).padStart(2,'0')}`;
    
    let statusHtml = '';
    if (m.from === 'user') {
      if (m.delivered) {
        statusHtml = '<span style="font-size:11px; color:var(--green);">已送达</span>';
      } else {
        const left = Math.max(0, m.deliverAt - Date.now());
        const hLeft = Math.floor(left / 3600000);
        const mLeft = Math.floor((left % 3600000) / 60000);
        statusHtml = `<span style="font-size:11px; color:var(--gray);">运送中 · 剩 ${hLeft}h${mLeft}m</span>`;
      }
    } else if (!m.read) {
      statusHtml = '<span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:#ff3b30; margin-right:6px;"></span>';
    }

    let whoText = m.from === 'user' ? `寄给 ${m.toName}` : `来自 ${m.fromName}`;
    if (m.isAutoLetter) {
      whoText += ' <span style="font-size:10px; color:#ff9500; background:rgba(255,149,0,0.1); padding:1px 4px; border-radius:4px; margin-left:4px; font-weight:400;">主动来信</span>';
    }
    const preview = (m.content || '').replace(/\n/g, ' ').slice(0, 30);

    return `
  <div style="position:relative; padding:14px 16px; border-bottom:1px solid var(--border); background:#fff;">
    <div onclick="openLetterDetail('${m.id}')" style="cursor:pointer;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
        <span style="font-size:14px; font-weight:600; color:#1d1d1f;">${statusHtml}${whoText}</span>
        <span style="font-size:11px; color:#b0b0b5;">${timeStr}</span>
      </div>
      <div style="font-size:13px; color:#86868b; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${preview}</div>
    </div>
    <span onclick="deleteMail('${m.id}')" style="position:absolute; right:16px; bottom:14px; font-size:12px; color:#ff3b30; padding:4px; cursor:pointer;">删除</span>
  </div>
`;
  }).join('');
}

function openWriteLetter() {
  if (!state.dreams || state.dreams.length === 0) return showToast('还没有梦角，无法写信');
  
  const sel = document.getElementById('letterTarget');
  sel.innerHTML = state.dreams.map(d => `<option value="${d.id}">${d.name}</option>`).join('');
  document.getElementById('letterContent').value = '';
  navigateTo('pageWriteLetter');
}

function sendLetter() {
  const targetId = document.getElementById('letterTarget').value;
  const content = document.getElementById('letterContent').value.trim();
  if (!content) return showToast('信件内容不能为空');
  
  const target = state.dreams.find(d => d.id === targetId);
  if (!target) return;
  if (!state.mails) state.mails = [];

  state.mails.push({
    id: 'mail_' + Date.now(),
    from: 'user',
    fromId: 'user',
    fromName: state.profile.name || '我',
    toId: targetId,
    toName: target.name,
    content: content,
    sentAt: Date.now(),
    deliverAt: genDeliverTime(), // 10-48小时
    delivered: false,
    isReply: false
  });
  saveState();
  showToast('信件已寄出，正在路上...');
  navigateTo('pageMailbox');
  switchMailTab('outbox');
}

function openLetterDetail(id) {
  const m = state.mails.find(x => x.id === id);
  if (!m) return;

  // 标记已读
  if (m.from !== 'user' && !m.read) {
    m.read = true;
    saveState();
    renderMailList();
  }

  const t = new Date(m.sentAt);
  const timeStr = `${t.getFullYear()}年${t.getMonth()+1}月${t.getDate()}日 ${String(t.getHours()).padStart(2,'0')}:${String(t.getMinutes()).padStart(2,'0')}`;
  
  document.getElementById('letterDetailTitle').textContent = m.from === 'user' ? `寄给 ${m.toName}` : `来自 ${m.fromName}`;
  
  let html = '<div style="padding:20px;">';
  html += `<div style="font-size:12px; color:#86868b; margin-bottom:20px; text-align:center;">${timeStr}</div>`;
  html += `<div style="background:#fff; border-radius:14px; padding:20px; box-shadow:0 2px 12px rgba(0,0,0,0.05); line-height:1.8; font-size:15px; color:#1d1d1f; white-space:pre-wrap; word-break:break-word;">${m.content}</div>`;
  
  if (m.from === 'user' && !m.delivered) {
    html += '<div style="text-align:center; margin-top:20px; font-size:13px; color:#86868b;">信件还在路上，请耐心等待...</div>';
  }
  html += '</div>';
  
  document.getElementById('letterDetailContent').innerHTML = html;
  navigateTo('pageLetterDetail');
}

// ================= 信件定时检查与 AI 回复 =================
function checkMailDelivery() {
  if (!state.mails || state.mails.length === 0) return;
  const now = Date.now();
  let changed = false;

  state.mails.forEach(m => {
    // 检查用户发出的信
    if (m.from === 'user' && !m.delivered && now >= m.deliverAt) {
      m.delivered = true;
      changed = true;
      // 触发梦角回信
      setTimeout(() => aiReplyLetter(m.id), 3000 + Math.random() * 5000);
    }
  });

  if (changed) {
    saveState();
    if (document.getElementById('pageMailbox').classList.contains('active')) {
      renderMailList();
    }
  }
}

function aiReplyLetter(letterId) {
  const original = state.mails.find(x => x.id === letterId);
  if (!original) return;
  const dream = state.dreams.find(d => d.id === original.toId);
  if (!dream || !state.cards) return;

  // 从字卡库抽 8-15 句
  const count = 8 + Math.floor(Math.random() * 8);
    const usableCards = getUsableCards(dream.id);
  if (usableCards.length === 0) return;

  const shuffled = [...usableCards].sort(() => Math.random() - 0.5);
  const picked = shuffled.slice(0, Math.min(count, shuffled.length));
  const content = picked.map(c => c.text).join('\n');

  state.mails.push({
    id: 'mail_' + Date.now(),
    from: 'dream',
    fromId: dream.id,
    fromName: dream.name,
    toId: 'user',
    toName: state.profile.name || '我',
    content: content,
    sentAt: Date.now(),
    deliverAt: Date.now(),
    delivered: true,
    read: false,
    isReply: true
  });
  saveState();
  
  if (document.getElementById('pageMailbox').classList.contains('active')) {
    renderMailList();
  }
  // 系统弹窗提示
  if (state.settings && state.settings.pushEnabled && Notification.permission === 'granted') {
    new Notification(dream.name, { body: '给你回信了，快去信箱看看吧' });
  }
}

// 启动时检查，并且每分钟检查一次
setTimeout(checkMailDelivery, 2000);
setInterval(checkMailDelivery, 60 * 1000);

// ================= 梦角主动写信彩蛋 =================
function checkAutoLetter() {
  if (!state.dreams || state.dreams.length === 0) return;
  if (!state.cards || state.cards.length === 0) return;
  if (!state.mails) state.mails = [];

  // 2% 概率触发
  if (Math.random() > 0.01) return;

  const dream = state.dreams[Math.floor(Math.random() * state.dreams.length)];

  const count = 8 + Math.floor(Math.random() * 8);
      const usableCards = getUsableCards(dream.id);
  if (usableCards.length === 0) return;
  
  const shuffled = [...usableCards].sort(() => Math.random() - 0.5);
  const picked = shuffled.slice(0, Math.min(count, shuffled.length));
  const content = picked.map(c => c.text).join('\n');

  state.mails.push({
    id: 'mail_' + Date.now(),
    from: 'dream',
    fromId: dream.id,
    fromName: dream.name,
    fromAvatar: dream.avatar || '',
    toId: 'user',
    toName: state.profile.name || '我',
    content: content,
    sentAt: Date.now(),
    deliverAt: Date.now(),
    delivered: true,
    read: false,
    isReply: false,
    isAutoLetter: true
  });

  // 👇 新增：在聊天界面插入系统小字提示 👇
  if (!state.chatSessions[dream.id]) state.chatSessions[dream.id] = [];
  state.chatSessions[dream.id].push({
    from: 'system',
    type: 'text',
    text: `「${dream.name}」给你写了一封信`,
    time: Date.now()
  });

  saveState();

  // 实时刷新聊天界面（如果你刚好在这个梦角的聊天里）
  if (state.currentChatId === dream.id && document.getElementById('pageChat').classList.contains('active')) {
    renderChatMessages();
  }

  // 实时刷新信箱列表
  if (document.getElementById('pageMailbox').classList.contains('active')) {
    renderMailList();
  }

  // 弹出系统通知
  if (state.settings && state.settings.pushEnabled && Notification.permission === 'granted') {
    new Notification(dream.name, { body: '给你写了一封主动来信' });
  }
}

setInterval(checkAutoLetter, 5 * 60 * 1000);
setTimeout(checkAutoLetter, 10000);

// ================= 日历核心逻辑 =================
let currentCalDate = new Date();
let currentCalMonth = new Date();
let currentCalMode = 'lunar'; // lunar(农历) 或 minimal(极简)
let currentDetailSchId = null;

function toggleCalendarModeMenu() {
  const menu = document.getElementById('calendarModeMenu');
  menu.style.display = menu.style.display === 'none' ? 'block' : 'none';
}

function setCalendarMode(mode) {
  currentCalMode = mode;
  const modeText = document.getElementById('calendarModeText');
  const items = document.querySelectorAll('.cal-mode-item');
  
  if (mode === 'lunar') {
    modeText.textContent = '农历模式';
    items[0].style.color = '#333'; items[0].style.fontWeight = '400';
    items[1].style.color = '#b0b0b5'; items[1].style.fontWeight = '600';
  } else {
    modeText.textContent = '极简模式';
    items[0].style.color = '#b0b0b5'; items[0].style.fontWeight = '600';
    items[1].style.color = '#333'; items[1].style.fontWeight = '400';
  }
  
  toggleCalendarModeMenu();
  renderCalendar();
}

function renderCalendar() {
  if (!state.schedules) state.schedules = [];
  const year = currentCalMonth.getFullYear();
  const month = currentCalMonth.getMonth();
  
  document.getElementById('calYear').textContent = year;
  document.getElementById('calMonth').textContent = String(month + 1).padStart(2, '0');

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();

  let html = '';
  for (let i = 0; i < firstDay; i++) html += '<div></div>';

  for (let d = 1; d <= daysInMonth; d++) {
    const dateObj = new Date(year, month, d);
    const isToday = dateObj.toDateString() === today.toDateString();
    const isSelected = dateObj.toDateString() === currentCalDate.toDateString();
    
    // 极简模式下，农历留空
    let lunarText = '';
    if (currentCalMode === 'lunar') {
      try {
        const lunarStr = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', { day: 'numeric' }).format(dateObj);
        lunarText = lunarStr === '初一' ? new Intl.DateTimeFormat('zh-CN-u-ca-chinese', { month: 'short' }).format(dateObj) : lunarStr;
      } catch (e) {}
    }

    const dateStr = `${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const hasSch = state.schedules.some(s => s.startStr.startsWith(dateStr));

    html += `<div class="cal-cell ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''}" onclick="selectCalDate(${year}, ${month}, ${d})">
      <div class="cal-date">${d}</div>
      <div class="cal-lunar">${lunarText}</div>
      ${hasSch ? '<div class="cal-dot"></div>' : ''}
    </div>`;
  }

  document.getElementById('calendarGrid').innerHTML = html;
  renderScheduleList();
}

function changeMonth(offset) {
  currentCalMonth.setMonth(currentCalMonth.getMonth() + offset);
  renderCalendar();
}

function selectCalDate(y, m, d) {
  currentCalDate = new Date(y, m, d);
  renderCalendar();
}

function renderScheduleList() {
  const list = document.getElementById('calendarScheduleList');
  const title = document.getElementById('scheduleDateTitle');
  const dateStr = `${currentCalDate.getFullYear()}-${String(currentCalDate.getMonth()+1).padStart(2,'0')}-${String(currentCalDate.getDate()).padStart(2,'0')}`;
  title.textContent = `${currentCalDate.getMonth()+1}月${currentCalDate.getDate()}日 日程`;
  
  const daySchedules = state.schedules.filter(s => s.startStr.startsWith(dateStr)).sort((a,b) => a.startTime - b.startTime);
  
  if (daySchedules.length === 0) {
    list.innerHTML = '<div style="text-align:center; color:#999; font-size:13px; padding:20px 0;">暂无日程</div>';
    return;
  }

  list.innerHTML = daySchedules.map(s => {
    const timeStr = s.startStr.split(' ')[1];
    // 梦角添加的日程会有特殊标记
    const dreamTag = s.isDreamAdd ? `<div style="font-size:11px; color:#007aff; margin-top:4px;">「${s.addedByName}」添加</div>` : '';
    return `<div class="sch-item" onclick="openScheduleDetail('${s.id}')" style="cursor:pointer;">
      <div class="sch-dot" style="background:${s.isDreamAdd ? '#ff9500' : 'var(--blue)'};"></div>
      <div class="sch-content">
        <div class="sch-title">${s.name}</div>
        <div class="sch-time">${timeStr} ${s.remindWay === 'dream' ? '· 梦角提醒' : ''}</div>
        ${dreamTag}
      </div>
    </div>`;
  }).join('');
}

// --- 日程详情与编辑 ---
function openScheduleDetail(id) {
  const s = state.schedules.find(x => x.id === id);
  if (!s) return;
  currentDetailSchId = id;

  document.getElementById('schDetailTitle').textContent = s.name;
  document.getElementById('schDetailDate').textContent = s.startStr.split(' ')[0];
  document.getElementById('schDetailTime').textContent = s.startStr.split(' ')[1];

  const dreamTag = document.getElementById('schDetailDreamTag');
  if (s.isDreamAdd) {
    dreamTag.style.display = 'block';
    dreamTag.textContent = `由「${s.addedByName}」添加`;
  } else {
    dreamTag.style.display = 'none';
  }

  let wayStr = '通知提醒';
  if (s.remindWay === 'dream') {
    const d = state.dreams.find(dr => dr.id === s.dreamId);
    wayStr = `梦角提醒 (${d ? d.name : '未知'})`;
  }
  document.getElementById('schDetailRemindWay').textContent = wayStr;

  // 倒计时
  let diff = s.startTime - Date.now();
  let cdText = '';
  if (diff > 0) {
    let mins = Math.floor(diff / 60000);
    cdText = mins < 60 ? `${mins}分钟后开始` : `${Math.floor(mins/60)}小时后开始`;
  } else cdText = '已开始或结束';
  document.getElementById('schDetailCountdown').textContent = cdText;

  navigateTo('pageScheduleDetail');
}

function openEditSchedule() {
  const s = state.schedules.find(x => x.id === currentDetailSchId);
  if (!s) return;
  
  document.getElementById('addSchTitle').textContent = '编辑日程';
  document.getElementById('schName').value = s.name;
  document.getElementById('schStartTime').value = s.startStr.replace(' ', 'T');
  document.getElementById('schRemindWay').value = s.remindWay;
  
  if (s.remindWay === 'dream') {
    document.getElementById('schDreamSelectGroup').style.display = 'block';
    document.getElementById('schDreamId').value = s.dreamId;
  } else {
    document.getElementById('schDreamSelectGroup').style.display = 'none';
  }
  
  navigateTo('pageAddSchedule');
}

function openAddSchedule() {
  const now = new Date();
  const localIso = new Date(now.getTime() - (now.getTimezoneOffset() * 60000)).toISOString().slice(0,16);
  document.getElementById('schName').value = '';
  document.getElementById('schStartTime').value = localIso;
  document.getElementById('schRemindWay').value = 'notify';
  document.getElementById('schDreamSelectGroup').style.display = 'none';
  document.getElementById('addSchTitle').textContent = '新建日程';
  currentDetailSchId = null; // 清空正在编辑的ID

  const dreamSel = document.getElementById('schDreamId');
  dreamSel.innerHTML = (state.dreams || []).map(d => `<option value="${d.id}">${d.name}</option>`).join('');
  
  navigateTo('pageAddSchedule');
}

document.addEventListener('change', function(e) {
  if (e.target.id === 'schRemindWay') {
    document.getElementById('schDreamSelectGroup').style.display = e.target.value === 'dream' ? 'block' : 'none';
  }
});

function saveNewSchedule() {
  const name = document.getElementById('schName').value.trim();
  const start = document.getElementById('schStartTime').value;
  const way = document.getElementById('schRemindWay').value;
  const dreamId = document.getElementById('schDreamId').value;
  
  if (!name || !start) return showToast('请填写完整');
  const startTime = new Date(start).getTime();

  if (!state.schedules) state.schedules = [];

  if (currentDetailSchId) {
    // 编辑模式
    const s = state.schedules.find(x => x.id === currentDetailSchId);
    if (s) {
      s.name = name; s.startStr = start.replace('T', ' '); s.startTime = startTime;
      s.remindWay = way; s.dreamId = way === 'dream' ? dreamId : '';
      s.reminded = false; // 重置提醒状态
    }
  } else {
    // 新建模式
    state.schedules.push({
      id: 'sch_' + Date.now(), name, startStr: start.replace('T', ' '), startTime,
      remindWay: way, dreamId: way === 'dream' ? dreamId : '', reminded: false
    });
  }
  
  saveState();
  showToast('保存成功');
  navigateTo('pageCalendar');
  currentCalDate = new Date(startTime);
  currentCalMonth = new Date(startTime);
  renderCalendar();
}

function deleteScheduleFromDetail() {
  if (!confirm('确定删除该日程吗？')) return;
  state.schedules = state.schedules.filter(s => s.id !== currentDetailSchId);
  saveState();
  showToast('已删除');
  navigateTo('pageCalendar');
  renderCalendar();
}

// ================= 日程定时提醒 =================
setInterval(() => {
  if (!state.schedules || state.schedules.length === 0) return;
  const now = Date.now();
  let changed = false;
  state.schedules.forEach(s => {
    if (s.reminded) return;
    if (now >= s.startTime - 5 * 60 * 1000 && now < s.startTime) {
      s.reminded = true;
      changed = true;
      
      if (s.remindWay === 'notify') {
        if (state.settings.pushEnabled && Notification.permission === 'granted') {
          new Notification('日程提醒', { body: `「${s.name}」5分钟后开始` });
        }
      } else if (s.remindWay === 'dream' && s.dreamId) {
        const dream = state.dreams.find(d => d.id === s.dreamId);
        if (dream) {
          if (!state.chatSessions[dream.id]) state.chatSessions[dream.id] = [];
          state.chatSessions[dream.id].push({ from: 'system', type: 'text', text: `「${dream.name}」提醒你：日程「${s.name}」即将开始`, time: Date.now() });
          if (state.currentChatId === dream.id) renderChatMessages();
          if (state.settings.pushEnabled && Notification.permission === 'granted') {
            new Notification(dream.name, { body: `提醒你：「${s.name}」5分钟后开始` });
          }
        }
      }
    }
  });
  if (changed) saveState();
}, 10000);


// ================= 梦角主动添加日程 =================
function checkAutoDreamSchedule() {
  if (!state.dreams || state.dreams.length === 0) return;
  if (!state.cards || state.cards.length === 0) return;

  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);

  state.dreams.forEach(dream => {
    // 每天最多加一条，30% 概率
    if (dream.lastScheduleDate === todayStr) return;
    if (Math.random() > 0.3) return;

        const usableCards = getUsableCards(dream.id);
    if (usableCards.length === 0) return;

    // 随机抽 1-3 张字卡拼成名字
    const getRandomText = () => {
      const count = 1 + Math.floor(Math.random() * 3);
      return [...usableCards].sort(() => Math.random() - 0.5).slice(0, count).map(c => c.text).join('，');
    };

    // 限制在接下来的 7 天内
    const randomDays = Math.floor(Math.random() * 7) + 1;
    const randomHour = 9 + Math.floor(Math.random() * 12); // 9点到21点
    const startDate = new Date();
    startDate.setDate(startDate.getDate() + randomDays);
    startDate.setHours(randomHour, 0, 0, 0);

    const pad = n => n < 10 ? '0' + n : n;
    const startStr = `${startDate.getFullYear()}-${pad(startDate.getMonth()+1)}-${pad(startDate.getDate())} ${pad(startDate.getHours())}:00`;

    state.schedules.push({
      id: 'sch_dream_' + Date.now(),
      name: getRandomText(),
      startStr,
      startTime: startDate.getTime(),
      remindWay: 'none',
      dreamId: dream.id,
      isDreamAdd: true,
      addedByName: dream.name,
      reminded: true // 梦角加的不用系统提醒
    });

    dream.lastScheduleDate = todayStr;

    // 发一条聊天小字提示
    if (!state.chatSessions[dream.id]) state.chatSessions[dream.id] = [];
    state.chatSessions[dream.id].push({
      from: 'system',
      type: 'text',
      text: `「${dream.name}」添加了一条新日程：${state.schedules[state.schedules.length-1].name}`,
      time: Date.now()
    });

    if (state.currentChatId === dream.id) renderChatMessages();
  });

  saveState();
  renderCalendar();
}

setInterval(checkAutoDreamSchedule, 6 * 60 * 60 * 1000); // 每6小时检查一次
setTimeout(checkAutoDreamSchedule, 5000); // 启动5秒后查一次

// ================= 补齐防注入工具函数 =================
function escapeHtml(s) {
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ================= 朋友圈核心逻辑 =================
if (!state.diaries) state.diaries = [];
window._diaryImages = []; // 临时存放待发布的图片

function renderDiaryCover() {
  if (!state.settings) state.settings = {};
  const cover = document.getElementById('diaryCover');
  if (cover) {
    if (state.settings.diaryCover) {
      cover.style.background = `url("${state.settings.diaryCover}") center/cover no-repeat`;
    } else {
      cover.style.background = 'linear-gradient(135deg, #a8c8e0, #7ec8e3)';
    }
  }
  document.getElementById('diaryCoverName').textContent = state.profile.name || '我';
  document.getElementById('diaryCoverStatus').textContent = state.profile.status || '';
  document.getElementById('diaryCoverAvatar').src = state.profile.avatar || `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='76' height='76' viewBox='0 0 76 76'%3E%3Crect width='76' height='76' rx='12' fill='%23e8e8ed'/%3E%3Ctext x='38' y='44' text-anchor='middle' fill='%2386868b' font-size='28'%3E👤%3C/text%3E%3C/svg%3E`;
}

function changeDiaryCover() {
  document.getElementById('diaryCoverInput').click();
}

function handleDiaryCover(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    if (!state.settings) state.settings = {};
    state.settings.diaryCover = ev.target.result;
    saveState();
    renderDiaryCover();
    showToast('封面已更新');
  };
  reader.readAsDataURL(file);
  e.target.value = '';
}

function renderDiaryList() {
  const container = document.getElementById('diaryList');
  if (!container) return;
  if (state.diaries.length === 0) {
    container.innerHTML = '<div style="padding:60px 20px;text-align:center;color:#86868b;font-size:14px;">还没有朋友圈，点右上角 ✎ 写下第一篇吧</div>';
    return;
  }

  const sorted = state.diaries.slice().sort((a, b) => b.time - a.time);

  container.innerHTML = sorted.map(d => {
    const t = new Date(d.time);
    const timeStr = `${t.getMonth()+1}月${t.getDate()}日 ${String(t.getHours()).padStart(2,'0')}:${String(t.getMinutes()).padStart(2,'0')}`;
    
    let realAvatar = state.profile.avatar || `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='44' height='44' viewBox='0 0 44 44'%3E%3Ccircle cx='22' cy='22' r='22' fill='%23e8e8ed'/%3E%3Ctext x='22' y='27' text-anchor='middle' fill='%2386868b' font-size='18'%3E👤%3C/text%3E%3C/svg%3E`;
    if (d.authorId !== 'user') {
      const dreamObj = state.dreams.find(x => x.id === d.authorId);
      if (dreamObj && dreamObj.avatar) realAvatar = dreamObj.avatar;
      else realAvatar = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='44' height='44' viewBox='0 0 44 44'%3E%3Ccircle cx='22' cy='22' r='22' fill='%23ffe0e8'/%3E%3Ctext x='22' y='27' text-anchor='middle' fill='%23d6336c' font-size='18'%3E💜%3C/text%3E%3C/svg%3E`;
    }

        // 👇 如果这条朋友圈已被删除
    if (d.deleted) {
      const authorName = d.authorId === 'user' ? (state.profile.name || '我') : (state.dreams.find(x => x.id === d.authorId)?.name || d.authorName);
      return `<div class="diary-item" style="opacity: 0.6;">
        <img class="diary-item-avatar" src="${realAvatar}">
        <div class="diary-item-body">
          <div class="diary-item-name">${authorName}</div>
          <div style="font-size:14px; color:#999; padding:16px 0; text-align:center; font-style:italic;">此朋友圈已被 ${authorName} 删除</div>
          <div class="diary-item-foot">
             <span class="diary-item-time">${timeStr}</span>
          </div>
        </div>
      </div>`;
    }

    let imagesHtml = '';
    if (d.images && d.images.length > 0) {
      if (d.images.length === 1) {
        imagesHtml = `<img src="${d.images[0]}" style="max-width:70%;max-height:200px;border-radius:8px;margin-top:8px;object-fit:cover;">`;
      } else {
        imagesHtml = '<div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:4px;margin-top:8px;max-width:75%;">';
        d.images.forEach(img => { imagesHtml += `<img src="${img}" style="width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:4px;">`; });
        imagesHtml += '</div>';
      }
    }

    if (!d.likes) d.likes = [];
    const isLiked = d.likes.includes('user');
    const likeNames = d.likes.map(id => id === 'user' ? (state.profile.name || '我') : (state.dreams.find(x => x.id === id)?.name || '梦角'));

    let commentsHtml = '';
    if (d.comments && d.comments.length > 0) {
      commentsHtml = '<div style="margin-top:8px;border-top:1px solid #f0f0f5;padding-top:8px;">';
      d.comments.forEach(c => {
        const clickAttr = c.authorId !== 'user' ? `onclick="replyDiaryComment('${d.id}', '${c.id}')" style="cursor:pointer;"` : '';
        commentsHtml += `<div style="display:flex;gap:6px;margin-bottom:6px;" ${clickAttr}>
          <div style="flex:1;font-size:13px;line-height:1.5;word-break:break-word;">
            <span style="font-weight:600;color:#576b95;">${c.authorName}</span>
            ${c.replyToName ? `<span style="color:var(--gray);"> 回复 </span><span style="font-weight:600;color:#576b95;">${c.replyToName}</span>` : ''}
            <span style="color:var(--text);margin-left:4px;">：${escapeHtml(c.text)}</span>
          </div>
        </div>`;
      });
      commentsHtml += '</div>';
    }

    return `<div class="diary-item">
      <img class="diary-item-avatar" src="${realAvatar}">
      <div class="diary-item-body">
        <div class="diary-item-name">${d.authorName}</div>
        <div class="diary-item-content">${escapeHtml(d.text)}</div>
        ${imagesHtml}
        <div class="diary-item-tags"><span>🌤 ${d.weather}</span><span>💭 ${d.mood}</span></div>
        <div class="diary-item-foot">
          <span class="diary-item-time">${timeStr}</span>
         <span class="diary-item-del" onclick="deleteDiary('${d.id}')">删除</span>
        </div>
        <div style="display:flex;justify-content:flex-start;align-items:center;margin-top:6px;gap:12px;">
          <span onclick="toggleLikeDiary('${d.id}')" style="font-size:13px;color:${isLiked ? '#d6336c' : '#576b95'};cursor:pointer;display:inline-flex;align-items:center;gap:4px;">
            ${isLiked ? '❤️ 取消' : '🤍 赞'}
          </span>
          <span onclick="openDiaryComment('${d.id}')" style="font-size:13px;color:#576b95;cursor:pointer;">💬 评论</span>
        </div>
        ${likeNames.length > 0 ? `<div style="background:#f7f7f7;padding:6px 10px;border-radius:6px;font-size:12px;color:#576b95;margin-top:8px;"><span style="color:#d6336c;margin-right:4px;">❤️</span> ${likeNames.join('，')}</div>` : ''}
        ${commentsHtml}
      </div>
    </div>`;
  }).join('');
}

function openWriteDiary() {
  window._diaryImages = [];
  document.getElementById('diaryText').value = '';
  renderDiaryImagePreviews();
  renderDiaryTags(); // 👈 初始化心情和天气标签
  navigateTo('pageWriteDiary');
}

function handleDiaryImageSelect(e) {
  const files = e.target.files;
  if (!files || files.length === 0) return;
  if (window._diaryImages.length + files.length > 9) return showToast('最多只能选 9 张');
  
  const promises = Array.from(files).map(file => new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = ev => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX = 800; let w = img.width, h = img.height;
        if (w > MAX) { h *= MAX / w; w = MAX; }
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }));

  Promise.all(promises).then(results => {
    results.forEach(base64 => { if (window._diaryImages.length < 9) window._diaryImages.push(base64); });
    renderDiaryImagePreviews();
  });
  e.target.value = '';
}

function renderDiaryImagePreviews() {
  const area = document.getElementById('diaryImagePreviewArea');
  if (!area) return;
  area.innerHTML = window._diaryImages.map((img, idx) => `
    <div style="position:relative; width:70px; height:70px; border-radius:8px; overflow:hidden;">
      <img src="${img}" style="width:100%;height:100%;object-fit:cover;">
      <span onclick="removeDiaryImage(${idx})" style="position:absolute; top:2px; right:2px; background:rgba(0,0,0,0.6); color:#fff; width:18px; height:18px; border-radius:50%; display:flex; justify-content:center; align-items:center; font-size:12px; cursor:pointer;">×</span>
    </div>
  `).join('');
  if (window._diaryImages.length < 9) {
    area.innerHTML += `<div onclick="document.getElementById('diaryImageInput').click()" style="width:70px; height:70px; background:#fff; border:1px dashed var(--border); border-radius:8px; display:flex; justify-content:center; align-items:center; font-size:24px; color:var(--gray); cursor:pointer;">+</div>`;
  }
}

function removeDiaryImage(idx) {
  window._diaryImages.splice(idx, 1);
  renderDiaryImagePreviews();
}

function saveUserDiary() {
  const text = document.getElementById('diaryText').value.trim();
  if (!text && window._diaryImages.length === 0) return showToast('写点什么或加张图吧');
  
  if (!state.diaries) state.diaries = [];
  state.diaries.push({
    id: 'diary_' + Date.now(),
    authorId: 'user',
    authorName: state.profile.name || '我',
    authorAvatar: state.profile.avatar || '',
    text: text,
    images: window._diaryImages.slice(),
    likes: [],
    mood: pickedMood,       // 👈 使用选中的心情
    weather: pickedWeather, // 👈 使用选中的天气
    time: Date.now(),
    comments: []
  });
  saveState();
  showToast('发布成功');
  navigateTo('pageScrapbook');
  renderDiaryList();
}

function toggleLikeDiary(diaryId) {
  const d = state.diaries.find(x => x.id === diaryId);
  if (!d) return;
  if (!d.likes) d.likes = [];

  const idx = d.likes.indexOf('user');
  if (idx > -1) {
    d.likes.splice(idx, 1); // 取消自己的赞
  } else {
    d.likes.push('user'); // 自己点赞
    // 👇 只有当你点赞时，才触发梦角点赞（取消赞不触发）
    triggerAiLike(diaryId); 
  }
  
  saveState();
  renderDiaryList();
}

function triggerAiLike(diaryId) {
  if (!state.dreams || state.dreams.length === 0) return;
  
  // 👇 核心修改：你点赞后，梦角只有 60% 的概率会跟着赞
  if (Math.random() > 0.6) return; 

  const dream = state.dreams[Math.floor(Math.random() * state.dreams.length)];
  
  // 👇 核心修改：延迟 3 到 15 秒后再赞，不要秒赞
  const delay = 3000 + Math.random() * 12000; 

  setTimeout(() => {
    const d = state.diaries.find(x => x.id === diaryId);
    if (d && d.likes && !d.likes.includes(dream.id)) {
      d.likes.push(dream.id); // 梦角点赞
      saveState();
      if (document.getElementById('pageScrapbook').classList.contains('active')) {
        renderDiaryList();
      }
    }
  }, delay);
}
function openDiaryComment(diaryId) {
  const text = prompt('写下你的评论：');
  if (!text || !text.trim()) return;
  const d = state.diaries.find(x => x.id === diaryId);
  if (!d) return;
  if (!d.comments) d.comments = [];
  
  d.comments.push({
    id: 'cmt_' + Date.now(),
    authorId: 'user',
    authorName: state.profile.name || '我',
    text: text.trim(),
    time: Date.now()
  });
  saveState();
  renderDiaryList();
  showToast('评论已发布');

  // 触发AI回复
  setTimeout(() => triggerAiComment(diaryId), 2000 + Math.random() * 3000);
}

function replyDiaryComment(diaryId, commentId) {
  const d = state.diaries.find(x => x.id === diaryId);
  if (!d || !d.comments) return;
  const target = d.comments.find(c => c.id === commentId);
  if (!target) return;

  const text = prompt(`回复 ${target.authorName}：`);
  if (!text || !text.trim()) return;

  d.comments.push({
    id: 'cmt_' + Date.now() + Math.random().toString(36).slice(2,6),
    authorId: 'user',
    authorName: state.profile.name || '我',
    text: text.trim(),
    time: Date.now(),
    replyToName: target.authorName
  });
  saveState();
  renderDiaryList();
  showToast('回复成功');
}

function triggerAiComment(diaryId) {
  const d = state.diaries.find(x => x.id === diaryId);
  if (!d) return;
  if (!state.dreams || state.dreams.length === 0) return;
  if (!state.cards || state.cards.length === 0) return;

  const dream = state.dreams[Math.floor(Math.random() * state.dreams.length)];
  if (!d.comments) d.comments = [];
  
      const usableCards = getUsableCards(dream.id);
  const text = usableCards.length > 0 ? usableCards[Math.floor(Math.random() * usableCards.length)].text : '……';

  d.comments.push({
    id: 'cmt_' + Date.now() + Math.random().toString(36).slice(2,6),
    authorId: dream.id,
    authorName: dream.name,
    text: text,
    time: Date.now()
  });
  saveState();
  if (document.getElementById('pageScrapbook').classList.contains('active')) renderDiaryList();
}

function deleteDiary(id) {
  if (!confirm('确定删除这篇朋友圈吗？')) return;
  state.diaries = state.diaries.filter(d => d.id !== id);
  saveState();
  renderDiaryList();
}

// ================= 梦角自动发朋友圈 =================
function checkAutoDiary() {
  if (!state.dreams || state.dreams.length === 0) return;
  if (!state.diaries) state.diaries = [];

  state.dreams.forEach(dream => {
    // 6小时内最多发一次
    const lastPost = state.diaries.filter(d => d.authorId === dream.id && !d.deleted).sort((a,b) => b.time - a.time)[0];
    if (lastPost && Date.now() - lastPost.time < 6 * 60 * 60 * 1000) return;
    if (Math.random() > 0.3) return; // 30% 概率发

        const usableCards = getUsableCards(dream.id);
    if (usableCards.length === 0) return;
    
    const count = 2 + Math.floor(Math.random() * 4);
    const text = [...usableCards].sort(() => Math.random() - 0.5).slice(0, count).map(c => c.text).join('\n');

    let allStickers = [];
    if (state.stickerGroups) {
      state.stickerGroups.forEach(g => { if (g.items) allStickers = allStickers.concat(g.items); });
    }

    let pickedImages = [];
    const imageCount = Math.floor(Math.random() * 10); 
    if (allStickers.length > 0 && imageCount > 0) {
      const shuffledStickers = [...allStickers].sort(() => Math.random() - 0.5);
      pickedImages = shuffledStickers.slice(0, Math.min(imageCount, shuffledStickers.length));
    }

    const moods = ['开心', '难过', '激动', '平静', '疲惫', '想念', '感动', '心慌', '生气', '冷静', '无聊', '焦虑', '兴奋', '害羞', '期待', '幸福', '孤单'];
    const weathers = ['晴朗', '多云', '小雨', '微风', '中雪', '起雾', '阴天', '中雨', '大雨', '暴雨', '小雪', '大雪', '雾霾', '大风', '冰雹', '彩虹'];
    
    state.diaries.push({
      id: 'diary_' + Date.now() + Math.random().toString(36).slice(2,6),
      authorId: dream.id,
      authorName: dream.name,
      text: text,
      images: pickedImages, 
      likes: [], 
      mood: moods[Math.floor(Math.random() * moods.length)],       
      weather: weathers[Math.floor(Math.random() * weathers.length)], 
      time: Date.now(),
      comments: []
    });

    // 👇 新增：发完朋友圈后，在聊天界面加一行小字提示
    if (!state.chatSessions[dream.id]) state.chatSessions[dream.id] = [];
    state.chatSessions[dream.id].push({
      from: 'system',
      type: 'text',
      text: `「${dream.name}」发布了一条朋友圈`,
      time: Date.now()
    });
    
    if (state.currentChatId === dream.id && document.getElementById('pageChat').classList.contains('active')) {
      renderChatMessages();
    }

    // 👇 新增：20% 概率删除自己以前发的一条朋友圈
    if (Math.random() < 0.2) {
      const myDiaries = state.diaries.filter(d => d.authorId === dream.id && !d.deleted);
      if (myDiaries.length > 0) {
        const targetDiary = myDiaries[Math.floor(Math.random() * myDiaries.length)];
        targetDiary.deleted = true;
        targetDiary.text = ''; // 清空文字防占用
        targetDiary.images = []; // 清空图片防占用
      }
    }
    
    saveState();
  });

  // 刷新朋友圈页面
  if (document.getElementById('pageScrapbook').classList.contains('active')) renderDiaryList();
}

setInterval(checkAutoDiary, 10 * 60 * 1000); // 每10分钟检查一次
setTimeout(checkAutoDiary, 5000); // 启动5秒后查一次

// ================= 心情与天气标签 =================
const WEATHERS = ['晴朗', '多云', '阴天', '小雨', '中雨', '大雨', '暴雨', '小雪', '中雪', '大雪', '暴雪', '雾霾', '大风', '冰雹', '彩虹'];
const MOODS = ['开心', '难过', '激动', '平静', '疲惫', '想念', '感动', '心慌', '生气', '冷静', '无聊', '焦虑', '兴奋', '害羞', '期待', '幸福', '孤单'];

let pickedMood = '开心';
let pickedWeather = '晴朗';

function renderDiaryTags() {
  const moodBox = document.getElementById('moodTags');
  const weatherBox = document.getElementById('weatherTags');
  
  if (moodBox) {
    moodBox.innerHTML = MOODS.map(m => {
      const isActive = m === pickedMood;
      return `<span onclick="pickMood('${m}')" style="flex-shrink:0;font-size:13px;padding:6px 14px;border-radius:16px;cursor:pointer;background:${isActive ? 'var(--blue)' : '#fff'};color:${isActive ? '#fff' : '#1d1d1f'};border:1px solid var(--border);transition:all 0.15s;">${m}</span>`;
    }).join('');
  }
  
  if (weatherBox) {
    weatherBox.innerHTML = WEATHERS.map(w => {
      const isActive = w === pickedWeather;
      return `<span onclick="pickWeather('${w}')" style="flex-shrink:0;font-size:13px;padding:6px 14px;border-radius:16px;cursor:pointer;background:${isActive ? 'var(--blue)' : '#fff'};color:${isActive ? '#fff' : '#1d1d1f'};border:1px solid var(--border);transition:all 0.15s;">${w}</span>`;
    }).join('');
  }
}

function pickMood(m) {
  pickedMood = m;
  renderDiaryTags();
}

function pickWeather(w) {
  pickedWeather = w;
  renderDiaryTags();
}

// ================= 梦角主动评论朋友圈 =================
function checkAutoCommentOnDiary() {
  if (!state.diaries || state.diaries.length === 0) return;
  if (!state.dreams || state.dreams.length === 0) return;
  if (!state.cards || state.cards.length === 0) return;

  // 只有 15% 概率触发，避免刷屏
  if (Math.random() > 0.15) return;

  // 找最近5条朋友圈
  const recent = state.diaries.slice().sort((a, b) => b.time - a.time).slice(0, 5);
  const diary = recent[Math.floor(Math.random() * recent.length)];
  const dream = state.dreams[Math.floor(Math.random() * state.dreams.length)];

  // 如果这个梦角已经评论过了，就不评了
  if (diary.comments && diary.comments.some(c => c.authorId === dream.id)) return;

      const usableCards = getUsableCards(dream.id);
  if (usableCards.length === 0) return;
  const text = usableCards[Math.floor(Math.random() * usableCards.length)].text;

  if (!diary.comments) diary.comments = [];
  diary.comments.push({
    id: 'cmt_' + Date.now(),
    authorId: dream.id,
    authorName: dream.name,
    text: text,
    time: Date.now()
  });
  saveState();
  
  if (document.getElementById('pageScrapbook').classList.contains('active')) {
    renderDiaryList();
  }
}
setInterval(checkAutoCommentOnDiary, 10 * 60 * 1000); // 每10分钟检查一次

// ================= 终极修复收尾 =================
function openClaimDreamPacketModal(packetId, msgIndex) {
  if (!state.currentChatId) return;
  const msgs = state.chatSessions[state.currentChatId] || [];
  const m = msgs[msgIndex];
  
  if (!m) return;
  if (m.claimed) return showToast('已经收下啦');
  if (m.refunded) return showToast('已经拒收啦');

  const isRp = m.type === 'dream_redpacket';
  const action = confirm(`「${m.message || m.giftName}」\n\n你要收下这个${isRp ? '红包' : '礼物'}吗？\n点【确定】收下，点【取消】拒收。`);

  if (action) {
    m.claimed = true;
    saveState();
    if (isRp) alert(`成功领取了 ${m.amount.toFixed(2)} 元！`);
    else alert(`成功收到了「${m.giftName}」！`);
    renderChatMessages();
  } else {
    m.refunded = true;
    m.claimed = false;
    saveState();
    showToast('已拒收');
    renderChatMessages();
  }
}

// ================= 通话悬浮球拖拽功能 =================
document.addEventListener('DOMContentLoaded', () => {
  const callMini = document.getElementById('callMini');
  if (!callMini) return;

  let isDragging = false;
  let hasMoved = false;
  let startX, startY, initialLeft, initialTop;

  function onDragStart(e) {
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    isDragging = true;
    hasMoved = false;
    
    const phoneRect = document.querySelector('.phone-container').getBoundingClientRect();
    const rect = callMini.getBoundingClientRect();
    initialLeft = rect.left - phoneRect.left;
    initialTop = rect.top - phoneRect.top;
    
    callMini.style.right = 'auto';
    callMini.style.bottom = 'auto';
    callMini.style.left = initialLeft + 'px';
    callMini.style.top = initialTop + 'px';
    
    startX = clientX; startY = clientY;
    e.preventDefault();
  }

  function onDragMove(e) {
    if (!isDragging) return;
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    const dx = clientX - startX;
    const dy = clientY - startY;
    
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) hasMoved = true;
    
    const phoneContainer = document.querySelector('.phone-container');
    const maxLeft = phoneContainer.offsetWidth - callMini.offsetWidth;
    const maxTop = phoneContainer.offsetHeight - callMini.offsetHeight;
    
    let newLeft = Math.max(0, Math.min(maxLeft, initialLeft + dx));
    let newTop = Math.max(0, Math.min(maxTop, initialTop + dy));
    
    callMini.style.left = newLeft + 'px';
    callMini.style.top = newTop + 'px';
  }

  function onDragEnd(e) {
    if (isDragging) {
      isDragging = false;
      // 如果没移动，就当做是点击，触发放大
      if (!hasMoved) expandCall();
    }
  }

  callMini.addEventListener('mousedown', onDragStart);
  document.addEventListener('mousemove', onDragMove);
  document.addEventListener('mouseup', onDragEnd);
  callMini.addEventListener('touchstart', onDragStart, { passive: false });
  document.addEventListener('touchmove', onDragMove, { passive: false });
  document.addEventListener('touchend', onDragEnd);
});

function deleteMail(id) {
  if (!confirm('确定删除这封信件吗？')) return;
  state.mails = state.mails.filter(m => m.id !== id);
  saveState();
  renderMailList();
  showToast('已删除');
}

// ================= 头像库标心渲染重写 =================
const originalRenderAvatarLib = renderAvatarLib;
renderAvatarLib = function() {
  if (!state.avatarLibrary) state.avatarLibrary = [];
  const grid = document.getElementById('avatarLibGrid');
  const editBtn = document.getElementById('avatarEditBtn');
  const editBar = document.getElementById('avatarEditBar');
  if (!grid) return;

  editBtn.textContent = isAvatarEditMode ? '完成' : '编辑';
  editBtn.style.color = isAvatarEditMode ? 'var(--red)' : 'var(--blue)';
  editBar.style.display = isAvatarEditMode ? 'flex' : 'none';

  if (state.avatarLibrary.length === 0) {
    grid.innerHTML = '<div class="avatar-lib-empty">还没有头像<br>点右上角 + 导入一批图片吧</div>';
    return;
  }

  grid.innerHTML = state.avatarLibrary.map((img, i) => {
    const selected = avatarSelectedIndices.includes(i);
    // 👇 判断有没有被标心
    const isLiked = state.likedAvatars.includes(img);
    return `
      <div class="avatar-lib-item ${selected ? 'selected' : ''}" onclick="avatarItemClick(${i})">
        <img src="${img}">
        ${isLiked && !isAvatarEditMode ? `<div style="position:absolute; bottom:4px; left:4px; font-size:16px; z-index:10; text-shadow:0 1px 3px rgba(0,0,0,0.5);">❤️</div>` : ''}
        ${isAvatarEditMode ? `<div class="avatar-lib-check ${selected ? 'checked' : ''}">${selected ? '✓' : ''}</div>` : ''}
      </div>
    `;
  }).join('');
};

// ================= 昵称库完整逻辑 =================
function renderNicknameLib() {
  const container = document.getElementById('nicknameListContainer');
  if (!container) return;
  
  // 👇 强制兜底
  if (!state.nicknameLibrary) state.nicknameLibrary = [];

  if (state.nicknameLibrary.length === 0) {
    container.innerHTML = '<div style="text-align:center; color:#999; padding:40px; font-size:14px;">还没有昵称，点右上角 + 添加</div>';
    return;
  }

  container.innerHTML = state.nicknameLibrary.map((item, index) => {
    // 如果老数据是纯字符串，兼容一下
    const text = typeof item === 'string' ? item : item.text;
    const liked = typeof item === 'object' ? item.liked : false;

    return `
      <div style="display:flex; justify-content:space-between; align-items:center; background:#fff; padding:12px 16px; border-radius:12px; margin-bottom:10px; box-shadow:0 2px 6px rgba(0,0,0,0.03);">
        <div style="flex:1; font-size:15px; color:#1d1d1f; display:flex; align-items:center; gap:8px;">
          ${text}
          ${liked ? '<span style="font-size:14px;">❤️</span>' : ''}
        </div>
        <div style="display:flex; gap:12px; font-size:16px; color:#ccc;">
          <span onclick="editNickname(${index})" style="cursor:pointer;">✎</span>
          <span onclick="deleteNickname(${index})" style="cursor:pointer; color:#ff3b30;">🗑</span>
        </div>
      </div>
    `;
  }).join('');
}

function openAddNicknameModal() {
  const input = prompt('输入昵称（支持批量添加，用换行或逗号隔开）：');
  if (!input || !input.trim()) return;
  
  const lines = input.split(/[\n,，;；]/).map(s => s.trim()).filter(s => s);
  let added = 0;
  
  lines.forEach(line => {
    // 防重复
    if (!state.nicknameLibrary.some(n => n.text === line)) {
      state.nicknameLibrary.push({ text: line, liked: false });
      added++;
    }
  });
  
  if (added > 0) {
    saveState();
    renderNicknameLib();
    showToast(`已添加 ${added} 个昵称`);
  } else {
    showToast('昵称已存在');
  }
}

function editNickname(index) {
  const item = state.nicknameLibrary[index];
  if (!item) return;
  const newText = prompt('编辑昵称：', item.text);
  if (newText && newText.trim() && newText.trim() !== item.text) {
    item.text = newText.trim();
    saveState();
    renderNicknameLib();
    showToast('昵称已修改');
  }
}

function deleteNickname(index) {
  if (!confirm('确定删除该昵称吗？')) return;
  state.nicknameLibrary.splice(index, 1);
  saveState();
  renderNicknameLib();
  showToast('已删除');
}

// ================= 梦角主动换头像/昵称 + 标心（重写定时器） =================
function checkAvatarAndNickname() {
  const now = Date.now();
  const last = state.lastAvatarScan || 0;
  const THREE_HOURS = 1 * 60 * 60 * 1000;
  if (now - last < THREE_HOURS) return;
  
  state.lastAvatarScan = now;
  saveState();

  // 1. 头像标心逻辑（50%概率）
  if (state.avatarLibrary && state.avatarLibrary.length > 0 && Math.random() < 0.1) {
    const randomAvatar = state.avatarLibrary[Math.floor(Math.random() * state.avatarLibrary.length)];
    if (!state.likedAvatars.includes(randomAvatar)) {
      state.likedAvatars.push(randomAvatar);
      // 随便找个梦角发个系统小字
      const d = state.dreams[Math.floor(Math.random() * state.dreams.length)];
      if (d) addAvatarSystemMsg(d.id, `「${d.name}」标记了一张喜欢的头像`);
    }
  }

  // 2. 昵称标心逻辑（50%概率）
  if (state.nicknameLibrary && state.nicknameLibrary.length > 0 && Math.random() < 0.1) {
    const unloved = state.nicknameLibrary.filter(n => !n.liked);
    if (unloved.length > 0) {
      const pick = unloved[Math.floor(Math.random() * unloved.length)];
      pick.liked = true;
      const d = state.dreams[Math.floor(Math.random() * state.dreams.length)];
      if (d) addAvatarSystemMsg(d.id, `「${d.name}」觉得「${pick.text}」这个名字很好听`);
    }
  }

  // 3. 换头像逻辑（原版 30%）
  if (state.avatarLibrary && state.avatarLibrary.length > 0 && Math.random() < 0.05) {
    const dreamA = state.dreams[Math.floor(Math.random() * state.dreams.length)];
    if (dreamA) {
      const newImg = state.avatarLibrary[Math.floor(Math.random() * state.avatarLibrary.length)];
      dreamA.avatar = newImg;
      addAvatarSystemMsg(dreamA.id, `「${dreamA.name}」为自己更换了头像`);
    }
  }

  // 4. 换昵称逻辑（原版换头像的 30%）
  if (state.nicknameLibrary && state.nicknameLibrary.length > 0 && Math.random() < 0.05) {
    const dreamA = state.dreams[Math.floor(Math.random() * state.dreams.length)];
    if (dreamA) {
      const newNameItem = state.nicknameLibrary[Math.floor(Math.random() * state.nicknameLibrary.length)];
      const isForDream = Math.random() < 0.5; // 50%给自己换，50%给用户换

      if (isForDream) {
        const oldName = dreamA.name; // 👈 先把旧名字存下来
        dreamA.name = newNameItem.text;
        addAvatarSystemMsg(dreamA.id, `「${oldName}」把自己的昵称改成了「${newNameItem.text}」`);
      } else {
        const oldUserName = state.profile.name || '你'; // 👈 存下用户的旧名字
        state.profile.name = newNameItem.text;
        addAvatarSystemMsg(dreamA.id, `「${dreamA.name}」把你的昵称从「${oldUserName}」改成了「${newNameItem.text}」`);
      }
    }
  }

  saveState();
  renderAll(); 
  if (state.currentChatId) renderChatMessages(); 
  renderContacts(); 
  if (document.getElementById('pageNickname').classList.contains('active')) renderNicknameLib();
}

// 把原来的定时器替换成这个
// (如果你之前有 setInterval(checkAvatarRandomChange, ...)，请把它删掉或注释掉)
setInterval(checkAvatarAndNickname, 60 * 1000);
setTimeout(checkAvatarAndNickname, 5000);

// ================= 真·无感音频后台保活 =================
window._keepAliveAudio = null;

function startKeepAlive() {
  if (window._keepAliveAudio) return;
  
  // 一段极短的 Base64 静音音频
  const silentAudio = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
  
  window._keepAliveAudio = new Audio(silentAudio);
  window._keepAliveAudio.loop = true;
  // 绝对不能设为0，设为0系统会认为是静音掐断。设为0.01极其微小，你听不见，但系统认定你在活跃！
  window._keepAliveAudio.volume = 0.01; 

  window._keepAliveAudio.play().then(() => {
    console.log("✅ 音频保活已启动，系统不敢冻结了");
  }).catch(e => {
    console.log("⚠️ 保活被浏览器拦截，需要你点一下屏幕");
    document.addEventListener('click', function() {
      window._keepAliveAudio.play().then(() => console.log("✅ 点击后保活成功"));
    }, { once: true });
  });
}

// 启动时尝试一次
setTimeout(startKeepAlive, 1000);

loadState(); // 👈 不要动你原本的这行代码

// ================= 密码锁逻辑 =================
function checkLockPassword() {
  const input = document.getElementById('lockPasswordInput').value;
  const errorMsg = document.getElementById('lockError');
  const lockScreen = document.getElementById('lockScreen');
  
  // 设定的密码
  const CORRECT_PASSWORD = 'L&H030328/';

  if (input === CORRECT_PASSWORD) {
    // 密码正确，把锁屏往上滑出（加个简单的动画）
    lockScreen.style.transition = 'transform 0.4s ease-in, opacity 0.4s ease-in';
    lockScreen.style.transform = 'translateY(-100%)';
    lockScreen.style.opacity = '0';
    
    // 动画结束后彻底移除节点
    setTimeout(() => {
      lockScreen.style.display = 'none';
    }, 400);

    // 如果之前有因为锁屏导致未初始化完的渲染，可以在此时强行刷新一次
    renderAll();
    if (state.currentChatId) renderChatMessages();
    
  } else {
    // 密码错误
    errorMsg.textContent = '密码错误，请重试！';
    document.getElementById('lockPasswordInput').value = '';
    document.getElementById('lockPasswordInput').focus();
    
    // 错误抖动效果
    const card = lockScreen.querySelector('div');
    card.style.transform = 'translateX(-10px)';
    setTimeout(() => card.style.transform = 'translateX(10px)', 50);
    setTimeout(() => card.style.transform = 'translateX(-10px)', 100);
    setTimeout(() => card.style.transform = 'translateX(0)', 150);
    
    // 3秒后清空错误提示
    setTimeout(() => { errorMsg.textContent = ''; }, 3000);
  }
}

// 每次刷新页面，自动让输入框获取焦点
document.addEventListener('DOMContentLoaded', () => {
  setTimeout(() => {
    const input = document.getElementById('lockPasswordInput');
    if (input) input.focus();
  }, 500);
});

// ================= 页面唤醒补偿机制 =================
// 当你切出网页又切回来时，立刻检查一次是否该发消息
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    // 稍微延迟 1 秒执行，等待网页渲染完毕
    setTimeout(() => {
      try { checkAutoMessage(); } catch(e){}
    }, 1000);
  }
});

function japaneseFilter(text) {
  if (!text || typeof text !== 'string') return text;
  
  // 精选400个绝对高频的简繁对照，体积小，绝不卡死
  const s2t = {
    "这":"這","个":"個","们":"們","来":"來","说":"說","过":"過","还":"還","为":"為","会":"會","对":"對","开":"開","关":"關","时":"時","没":"沒","爱":"愛","见":"見","听":"聽","觉":"覺","点":"點","样":"樣","从":"從","问":"問","头":"頭","儿":"兒","实":"實","动":"動","脸":"臉","吗":"嗎","里":"裡","后":"後","发":"發","写":"寫","读":"讀","记":"記","让":"讓","认":"認","识":"識","语":"語","话":"話","请":"請","谁":"誰","谢":"謝","欢":"歡","乐":"樂","难":"難","边":"邊","变":"變","别":"別","带":"帶","当":"當","灯":"燈","电":"電","东":"東","风":"風","刚":"剛","给":"給","国":"國","机":"機","间":"間","将":"將","经":"經","静":"靜","连":"連","两":"兩","买":"買","卖":"賣","门":"門","鸟":"鳥","钱":"錢","伤":"傷","烧":"燒","声":"聲","师":"師","岁":"歲","台":"臺","万":"萬","卫":"衛","温":"溫","无":"無","习":"習","现":"現","响":"響","寻":"尋","压":"壓","亚":"亞","严":"嚴","颜":"顏","阳":"陽","药":"藥","业":"業","页":"頁","义":"義","议":"議","阴":"陰","应":"應","与":"與","远":"遠","愿":"願","云":"雲","杂":"雜","脏":"髒","战":"戰","张":"張","长":"長","阵":"陣","争":"爭","证":"證","只":"隻","种":"種","众":"眾","周":"週","转":"轉","庄":"莊","装":"裝","状":"狀","准":"準","总":"總","组":"組","妈":"媽","猫":"貓","宝":"寶","丰":"豐","临":"臨","丽":"麗","举":"舉","乌":"烏","乔":"喬","乡":"鄉","书":"書","乱":"亂","于":"於","亏":"虧","产":"產","亲":"親","亿":"億","仅":"僅","价":"價","优":"優","伙":"夥","伟":"偉","传":"傳","伪":"偽","侠":"俠","侣":"侶","俩":"倆","俭":"儉","债":"債","倾":"傾","偿":"償","党":"黨","兰":"蘭","兴":"興","养":"養","兽":"獸","内":"內","冈":"岡","册":"冊","军":"軍","农":"農","冲":"衝","决":"決","况":"況","冻":"凍","净":"淨","凉":"涼","减":"減","凤":"鳳","画":"畫","单":"單","动":"動","历":"歷","双":"雙","听":"聽","叶":"葉","号":"號","只":"隻","台":"臺","叹":"嘆","启":"啟","吴":"吳","员":"員","呛":"嗆","呜":"嗚","响":"響","哑":"啞","唤":"喚","啧":"嘖","喷":"噴","嚣":"囂","团":"團","园":"園","围":"圍","图":"圖","圆":"圓","圣":"聖","场":"場","坏":"壞","块":"塊","坚":"堅","坛":"壇","坟":"墳","坠":"墜","垄":"壟","型":"型","垒":"壘","垦":"墾","垫":"墊","墙":"牆","壮":"壯","声":"聲","壳":"殼","壶":"壺","处":"處","备":"備","复":"復","够":"夠","头":"頭","夸":"誇","夹":"夾","夺":"奪","奋":"奮","奖":"獎","妆":"妝","妇":"婦","妈":"媽","娄":"婁","娅":"婭","娇":"嬌","娱":"娛","婴":"嬰","婵":"嬋","孙":"孫","学":"學","宁":"寧","宝":"寶","实":"實","宠":"寵","审":"審","宪":"憲","宫":"宮","宽":"寬","宾":"賓","寝":"寢","对":"對","寻":"尋","导":"導","寿":"壽","将":"將","尔":"爾","尘":"塵","尝":"嘗","尧":"堯","尽":"盡","层":"層","届":"屆","属":"屬","屡":"屢","屿":"嶼","岁":"歲","岂":"豈","岗":"崗","岛":"島","岭":"嶺","岳":"嶽","峡":"峽","峦":"巒","币":"幣","帅":"帥","师":"師","帐":"帳","帘":"簾","帜":"幟","带":"帶","帮":"幫","广":"廣","庆":"慶","庐":"廬","库":"庫","应":"應","庙":"廟","庞":"龐","废":"廢","开":"開","异":"異","弃":"棄","张":"張","弥":"彌","弯":"彎","弹":"彈","强":"強","归":"歸","录":"錄","彦":"彥","彻":"徹","径":"徑","忆":"憶","忏":"懺","忧":"憂","怀":"懷","态":"態","怂":"慫","怅":"悵","怜":"憐","总":"總","怼":"懟","恋":"戀","恒":"恆","恳":"懇","恶":"惡","恸":"慟","恼":"惱","悦":"悅","悬":"懸","惊":"驚","惧":"懼","惨":"慘","惩":"懲","惫":"憊","惭":"慚","惮":"憚","惯":"慣","愤":"憤","愿":"願","慑":"懾","懒":"懶","戏":"戲","户":"戶","扑":"撲","执":"執","扩":"擴","扫":"掃","扬":"揚","扰":"擾","抚":"撫","抛":"拋","抢":"搶","护":"護","报":"報","担":"擔","拟":"擬","拢":"攏","拣":"揀","拥":"擁","拦":"攔","拧":"擰","拨":"撥","择":"擇","挂":"掛","挚":"摯","挛":"攣","挞":"撻","挟":"挾","挠":"撓","挡":"擋","挣":"掙","挤":"擠","挥":"揮","捞":"撈","损":"損","捡":"撿","换":"換","捣":"搗","据":"據","捻":"捻","掳":"擄","掷":"擲","揽":"攬","搀":"攙","搁":"擱","搂":"摟","搅":"攪","携":"攜","摄":"攝","摆":"擺","摇":"搖","摊":"攤","撑":"撐","撵":"攆","撷":"擷","撸":"擼","攒":"攢","敌":"敵","敛":"斂","数":"數","斋":"齋","斗":"鬥","斩":"斬","断":"斷","无":"無","旧":"舊","时":"時","旷":"曠","昙":"曇","昼":"晝","显":"顯","晋":"晉","晒":"曬","晓":"曉","晕":"暈","晖":"暉","暂":"暫","暧":"曖","札":"札","术":"術","朴":"樸","机":"機","杀":"殺","杂":"雜","权":"權","条":"條","来":"來","杨":"楊","杰":"傑","极":"極","构":"構","枢":"樞","枣":"棗","枪":"槍","枫":"楓","柜":"櫃","柠":"檸","标":"標","栈":"棧","栋":"棟","栏":"欄","树":"樹","栖":"棲","样":"樣","桥":"橋","桦":"樺","桧":"檜","桨":"槳","桩":"樁","梦":"夢","检":"檢","棂":"櫺","楼":"樓","榄":"欖","榈":"櫚","榉":"櫸","横":"橫","樯":"檣","樱":"櫻","橱":"櫥","橹":"櫓","橼":"櫞","檐":"簷","檩":"檁","欢":"歡","欧":"歐","歼":"殲","殇":"殤","残":"殘","殒":"殞","殓":"殮","殚":"殫","殡":"殯","殴":"毆","毁":"毀","毂":"轂","毕":"畢","毙":"斃","毡":"氈","气":"氣","氢":"氫","氩":"氬","氲":"氳","汇":"匯","汉":"漢","污":"汙","汤":"湯","汹":"洶","沟":"溝","没":"沒","沥":"瀝","沦":"淪","沧":"滄","沪":"滬","泞":"濘","泪":"淚","泷":"瀧","泸":"瀘","泻":"瀉","泼":"潑","泽":"澤","泾":"涇","洁":"潔","洒":"灑","洼":"窪","浃":"浹","浅":"淺","浆":"漿","浇":"澆","浊":"濁","测":"測","济":"濟","浏":"瀏","浑":"渾","浒":"滸","浓":"濃","浔":"潯","涂":"塗","涌":"湧","涛":"濤","涝":"澇","涞":"淶","涟":"漣","涡":"渦","涣":"渙","涤":"滌","润":"潤","涧":"澗","涨":"漲","涩":"澀","淀":"澱","渊":"淵","渍":"漬","渎":"瀆","渐":"漸","渔":"漁","渗":"滲","温":"溫","湾":"灣","湿":"濕","溃":"潰","溅":"濺","滚":"滾","滞":"滯","满":"滿","滤":"濾","滥":"濫","滨":"濱","滩":"灘","潇":"瀟","潋":"瀲","潍":"濰","潜":"潛","澜":"瀾","濒":"瀕","灏":"灝","灭":"滅","灵":"靈","灾":"災","灿":"燦","炉":"爐","炖":"燉","炜":"煒","点":"點","炼":"煉","炽":"熾","烁":"爍","烂":"爛","烃":"烴","烛":"燭","烟":"煙","烦":"煩","烧":"燒","烨":"燁","烩":"燴","烫":"燙","烬":"燼","热":"熱","焕":"煥","焖":"燜","爱":"愛","爷":"爺","牍":"牘","牦":"犛","牵":"牽","牺":"犧","犊":"犢","状":"狀","犹":"猶","狈":"狽","狞":"獰","独":"獨","狭":"狹","狮":"獅","狰":"猙","狱":"獄","狲":"猻","猎":"獵","猪":"豬","猫":"貓","猬":"蝟","献":"獻","獭":"獺","玑":"璣","玛":"瑪","玮":"瑋","环":"環","现":"現","玺":"璽","珐":"琺","珑":"瓏","珰":"璫","琏":"璉","琐":"瑣","琼":"瓊","瑶":"瑤","瑷":"璦","璎":"瓔","瓒":"瓚","瓮":"甕","瓯":"甌","电":"電","画":"畫","畅":"暢","畴":"疇","疖":"癤","疗":"療","疟":"瘧","疠":"癘","疡":"瘍","疮":"瘡","疯":"瘋","疱":"皰","疴":"痾","痈":"癰","痉":"痙","痒":"癢","痨":"癆","痪":"瘓","痫":"癇","瘅":"癉","瘆":"瘮","瘗":"瘞","瘘":"瘻","瘪":"癟","瘫":"癱","瘾":"癮","瘿":"癭","癞":"癩","癣":"癬","癫":"癲","皑":"皚","皱":"皺","皲":"皸","盏":"盞","盐":"鹽","监":"監","盖":"蓋","盗":"盜","盘":"盤","着":"著","睁":"睜","睐":"睞","睑":"瞼","瞒":"瞞","瞩":"矚","矫":"矯","矶":"磯","矾":"礬","矿":"礦","砀":"碭","码":"碼","砖":"磚","砚":"硯","砺":"礪","砾":"礫","础":"礎","硕":"碩","硖":"硤","硗":"磽","确":"確","碍":"礙","碛":"磧","碜":"磣","碱":"鹼","礼":"禮","祎":"禕","祢":"禰","祯":"禎","祷":"禱","祸":"禍","禀":"稟","禄":"祿","禅":"禪","离":"離","秃":"禿","秆":"稈","积":"積","称":"稱","秽":"穢","秾":"穠","稆":"穭","税":"稅","稣":"穌","稳":"穩","穑":"穡","穷":"窮","窃":"竊","窍":"竅","窑":"窯","窜":"竄","窝":"窩","窥":"窺","窦":"竇","竖":"豎","竞":"競","笃":"篤","笋":"筍","笔":"筆","笕":"筧","笺":"箋","笼":"籠","笾":"籩","筑":"築","筚":"篳","筛":"篩","筜":"簹","筝":"箏","筹":"籌","签":"簽","简":"簡","箓":"籙","箦":"簀","箧":"篋","箨":"籜","箩":"籮","箪":"簞","箫":"簫","篑":"簣","篓":"簍","篮":"籃","篱":"籬","簖":"籪","籁":"籟","类":"類","籼":"秈","粜":"糶","粝":"糲","粤":"粵","粪":"糞","粮":"糧","糁":"糝","紧":"緊","絷":"縶","纠":"糾","纡":"紆","红":"紅","纣":"紂","纤":"纖","纥":"紇","约":"約","级":"級","纨":"紈","纩":"纊","纪":"紀","纫":"紉","纬":"緯","纭":"紜","纯":"純","纰":"紕","纱":"紗","纲":"綱","纳":"納","纵":"縱","纶":"綸","纷":"紛","纸":"紙","纹":"紋","纺":"紡","纽":"紐","线":"線","练":"練","组":"組","绅":"紳","细":"細","织":"織","终":"終","绊":"絆","绍":"紹","绎":"繹","经":"經","绑":"綁","绒":"絨","结":"結","绕":"繞","绘":"繪","给":"給","绚":"絢","绛":"絳","络":"絡","绝":"絕","绞":"絞","统":"統","绢":"絹","绣":"繡","绥":"綏","继":"繼","绩":"績","绪":"緒","续":"續","绮":"綺","绰":"綽","绳":"繩","维":"維","绵":"綿","绷":"繃","绸":"綢","综":"綜","绽":"綻","绿":"綠","缀":"綴","缄":"緘","缅":"緬","缆":"纜","缉":"緝","缎":"緞","缓":"緩","缔":"締","缕":"縷","编":"編","缘":"緣","缚":"縛","缜":"縝","缝":"縫","缠":"纏","缤":"繽","缨":"纓","缩":"縮","缪":"繆","缮":"繕","缰":"韁","缴":"繳","网":"網","罗":"羅","罚":"罰","罢":"罷","羁":"羈","羡":"羨","翘":"翹","耸":"聳","耻":"恥","聂":"聶","聋":"聾","职":"職","联":"聯","聪":"聰","肃":"肅","肠":"腸","肤":"膚","肾":"腎","肿":"腫","胀":"脹","胁":"脅","胆":"膽","胜":"勝","胧":"朧","胨":"腖","胪":"臚","胫":"脛","胶":"膠","脉":"脈","脍":"膾","脏":"髒","脐":"臍","脑":"腦","脓":"膿","脚":"腳","脱":"脫","脸":"臉","腊":"臘","腌":"醃","腻":"膩","腾":"騰","舆":"輿","舰":"艦","舱":"艙","艰":"艱","艳":"豔","艺":"藝","节":"節","芜":"蕪","芦":"蘆","苇":"葦","苍":"蒼","苏":"蘇","苹":"蘋","茎":"莖","茏":"蘢","茧":"繭","荆":"荊","荐":"薦","荚":"莢","荞":"蕎","荟":"薈","荠":"薺","荡":"蕩","荣":"榮","荤":"葷","荧":"熒","荫":"蔭","药":"藥","莱":"萊","莲":"蓮","获":"獲","莹":"瑩","莺":"鶯","萝":"蘿","萤":"螢","营":"營","萧":"蕭","萨":"薩","葱":"蔥","蒋":"蔣","蓝":"藍","蓟":"薊","蓦":"驀","蔷":"薔","蔼":"藹","蕴":"蘊","薮":"藪","藓":"蘚","虏":"虜","虑":"慮","虚":"虛","虫":"蟲","虽":"雖","虾":"蝦","蚀":"蝕","蚁":"蟻","蚂":"螞","蚕":"蠶","蚝":"蠔","蚬":"蜆","蛊":"蠱","蛎":"蠣","蛏":"蟶","蛮":"蠻","蛰":"蟄","蜕":"蛻","蜗":"蝸","蜡":"蠟","蝇":"蠅","蝉":"蟬","蝎":"蠍","蝼":"螻","蝾":"蠑","螨":"蟎","衅":"釁","衔":"銜","补":"補","衬":"襯","袄":"襖","装":"裝","裆":"襠","裤":"褲","裥":"襇","褛":"褸","褴":"襤","见":"見","观":"觀","规":"規","觅":"覓","视":"視","览":"覽","觉":"覺","觊":"覬","觋":"覡","觌":"覿","觎":"覦","觏":"覯","觐":"覲","觑":"覷","触":"觸","誉":"譽","誊":"謄","计":"計","订":"訂","讣":"訃","认":"認","讥":"譏","讦":"訐","讧":"訌","讨":"討","让":"讓","讪":"訕","讫":"訖","训":"訓","议":"議","讯":"訊","记":"記","讲":"講","讳":"諱","讴":"謳","讵":"詎","讶":"訝","讷":"訥","许":"許","讹":"訛","论":"論","讼":"訟","讽":"諷","设":"設","访":"訪","诀":"訣","证":"證","诂":"詁","诃":"訶","评":"評","诅":"詛","识":"識","诈":"詐","诉":"訴","诊":"診","诋":"詆","诌":"謅","词":"詞","诎":"詘","诏":"詔","译":"譯","诒":"詒","诓":"誆","诔":"誄","试":"試","诗":"詩","诘":"詰","诙":"詼","诚":"誠","诛":"誅","诜":"詵","诞":"誕","诟":"詬","诠":"詮","诡":"詭","询":"詢","诣":"詣","诤":"諍","该":"該","详":"詳","诧":"詫","诨":"諢","诩":"詡","诫":"誡","诬":"誣","语":"語","诮":"誚","误":"誤","诰":"誥","诱":"誘","诲":"誨","诳":"誑","说":"說","诵":"誦","请":"請","诸":"諸","诺":"諾","读":"讀","诽":"誹","课":"課","诿":"諉","谀":"諛","谁":"誰","调":"調","谄":"諂","谅":"諒","谆":"諄","谈":"談","谊":"誼","谋":"謀","谌":"諶","谍":"諜","谎":"謊","谏":"諫","谐":"諧","谑":"謔","谒":"謁","谓":"謂","谔":"諤","谕":"諭","谖":"諼","谗":"讒","谙":"諳","谚":"諺","谛":"諦","谜":"謎","谟":"謨","谢":"謝","谣":"謠","谤":"謗","谦":"謙","谧":"謐","谨":"謹","谩":"謾","谪":"謫","谬":"謬","谭":"譚","谮":"譖","谯":"譙","谰":"讕","谱":"譜","谲":"譎","谴":"譴","谵":"譫","谶":"讖","谷":"穀","贝":"貝","贞":"貞","负":"負","贡":"貢","财":"財","责":"責","贤":"賢","败":"敗","账":"賬","货":"貨","质":"質","贩":"販","贪":"貪","贫":"貧","贬":"貶","购":"購","贮":"貯","贯":"貫","贰":"貳","贱":"賤","贲":"賁","贴":"貼","贵":"貴","贷":"貸","贸":"貿","费":"費","贺":"賀","贻":"貽","贼":"賊","贾":"賈","贿":"賄","赁":"賃","赂":"賂","赃":"贓","资":"資","赅":"賅","赆":"贐","赇":"賕","赈":"賑","赉":"賚","赊":"賒","赋":"賦","赌":"賭","赎":"贖","赏":"賞","赐":"賜","赓":"賡","赔":"賠","赖":"賴","赘":"贅","赚":"賺","赛":"賽","赝":"贗","赞":"贊","赠":"贈","赡":"贍","赢":"贏","赣":"贛","赵":"趙","赶":"趕","趋":"趨","趱":"趲","跃":"躍","跄":"蹌","跞":"躒","践":"踐","跷":"蹺","跸":"蹕","跹":"躚","跻":"躋","踊":"踴","踌":"躊","踪":"蹤","踬":"躓","踯":"躑","蹑":"躡","蹒":"蹣","蹰":"躕","蹿":"躥","躁":"躁","躏":"躪","躯":"軀","车":"車","轧":"軋","轨":"軌","轩":"軒","轫":"軔","转":"轉","轭":"軛","轮":"輪","软":"軟","轰":"轟","轴":"軸","轶":"軼","轷":"軤","轸":"軫","轹":"轢","轺":"軺","轻":"輕","轼":"軾","载":"載","轿":"轎","辀":"輈","辁":"輇","辂":"輅","较":"較","辄":"輒","辅":"輔","辆":"輛","辇":"輦","辈":"輩","辉":"輝","辊":"輥","辋":"輞","辍":"輟","辎":"輜","辏":"輳","辐":"輻","辑":"輯","输":"輸","辔":"轡","辕":"轅","辖":"轄","辗":"輾","辘":"轆","辙":"轍","辚":"轔","辞":"辭","辩":"辯","辫":"辮","边":"邊","辽":"遼","达":"達","迁":"遷","过":"過","迈":"邁","运":"運","还":"還","这":"這","进":"進","远":"遠","违":"違","连":"連","迟":"遲","迩":"邇","迳":"逕","迹":"跡","适":"適","选":"選","逊":"遜","递":"遞","逦":"邐","逻":"邏","遗":"遺","遥":"遙","邓":"鄧","邝":"鄺","邬":"鄔","邮":"郵","邹":"鄒","邺":"鄴","邻":"鄰","郁":"鬱","郏":"郟","郐":"鄶","郑":"鄭","郓":"鄆","郦":"酈","郧":"鄖","郸":"鄲","酝":"醞","酱":"醬","酽":"釅","酿":"釀","释":"釋","里":"裡","鉴":"鑒","銮":"鑾","錾":"鏨","钅":"釒","钆":"釓","钇":"釔","针":"針","钉":"釘","钊":"釗","钋":"釙","钌":"釕","钍":"釷","钎":"釺","钏":"釧","钐":"釤","钒":"釩","钓":"釣","钔":"鍆","钕":"釹","钖":"鍚","钗":"釵","钘":"鈃","钙":"鈣","钚":"鈈","钛":"鈦","钜":"鉅","钝":"鈍","钞":"鈔","钟":"鐘","钠":"鈉","钡":"鋇","钢":"鋼","钣":"鈑","钤":"鈐","钥":"鑰","钦":"欽","钧":"鈞","钨":"鎢","钩":"鉤","钪":"鈧","钫":"鈁","钬":"鈥","钭":"鈄","钮":"鈕","钯":"鈀","钰":"鈺","钱":"錢","钲":"鉦","钳":"鉗","钴":"鈷","钵":"缽","钷":"鉕","钹":"鈸","钺":"鉞","钻":"鑽","钼":"鉬","钽":"鉭","钾":"鉀","钿":"鈿","铀":"鈾","铁":"鐵","铂":"鉑","铃":"鈴","铄":"鑠","铅":"鉛","铆":"鉚","铈":"鈰","铉":"鉉","铊":"鉈","铋":"鉍","铌":"鈮","铍":"鈹","铎":"鐸","铏":"鉶","铐":"銬","铑":"銠","铒":"鉺","铕":"銪","铗":"鋏","铘":"鋣","铙":"鐃","铚":"銍","铛":"鐺","铜":"銅","铝":"鋁","铞":"銱","铟":"銦","铠":"鎧","铡":"鍘","铢":"銖","铣":"銑","铤":"鋌","铥":"銩","铦":"銛","铧":"鏵","铨":"銓","铩":"鎩","铪":"鉿","铫":"銚","铬":"鉻","铭":"銘","铮":"錚","铯":"銫","铰":"鉸","铱":"銥","铲":"鏟","铳":"銃","铴":"鐋","铵":"銨","银":"銀","铷":"銣","铸":"鑄","铹":"鐒","铺":"鋪","铻":"鋙","铼":"錸","铽":"鋱","链":"鏈","铿":"鏗","销":"銷","锁":"鎖","锂":"鋰","锃":"鋥","锄":"鋤","锅":"鍋","锆":"鋯","锇":"鋨","锈":"鏽","锉":"銼","锊":"鋝","锋":"鋒","锌":"鋅","锍":"鋶","锎":"鐦","锏":"鐧","锐":"銳","锑":"銻","锒":"鋃","锓":"鋟","锔":"鋦","锕":"錒","锖":"錆","锗":"鍺","错":"錯","锚":"錨","锜":"錡","锝":"錁","锞":"錕","锟":"錩","锠":"錫","锡":"錫","锢":"錮","锣":"鑼","锤":"錘","锥":"錐","锦":"錦","锧":"鑕","锨":"鍁","锩":"鍥","锪":"鍃","锫":"錇","锬":"錟","锭":"錠","键":"鍵","锯":"鋸","锰":"錳","锱":"錙","锲":"鍥","锳":"鍈","锴":"鍇","锵":"鏘","锶":"鍶","锷":"鍔","锸":"鍤","锹":"鍬","锺":"鍾","锻":"鍛","锼":"鎪","锽":"鍠","锾":"鍰","锿":"鎄","镀":"鍍","镁":"鎂","镂":"鏤","镃":"鎡","镄":"鐨","镅":"鎇","镆":"鏌","镇":"鎮","镈":"鎛","镉":"鎘","镊":"鑷","镋":"钂","镌":"鐫","镍":"鎳","镎":"鎿","镏":"鎦","镐":"鎬","镑":"鎊","镒":"鎰","镓":"鎵","镔":"鑌","镕":"鎔","镖":"鏢","镗":"鏜","镘":"鏝","镙":"鏍","镚":"鏰","镛":"鏞","镜":"鏡","镝":"鏑","镞":"鏃","镟":"鏇","镠":"鏐","镡":"鐔","镢":"钁","镣":"鐐","镤":"鏷","镥":"鑥","镦":"鐓","镧":"鑭","镨":"鐠","镩":"鑹","镪":"鏹","镫":"鐙","镬":"鑊","镭":"鐳","镮":"鐶","镯":"鐲","镰":"鐮","镱":"鐿","镲":"鑔","镳":"鑣","镴":"鑞","镵":"鑱","镶":"鑲","长":"長","门":"門","闩":"閂","闪":"閃","闫":"閆","闭":"閉","问":"問","闯":"闖","闰":"閏","闱":"闈","闲":"閑","闳":"閎","间":"間","闵":"閔","闶":"閌","闷":"悶","闸":"閘","闹":"鬧","闺":"閨","闻":"聞","闼":"闥","闽":"閩","闾":"閭","闿":"闓","阀":"閥","阁":"閣","阂":"閡","阃":"閫","阄":"鬮","阅":"閱","阆":"閬","阇":"闍","阈":"閾","阉":"閹","阊":"閶","阋":"鬩","阌":"閿","阍":"閽","阎":"閻","阏":"閼","阐":"闡","阑":"闌","阒":"闃","阓":"闠","阔":"闊","阕":"闋","阖":"闔","阗":"闐","阘":"闒","阙":"闕","阚":"闞","阛":"闤","队":"隊","阳":"陽","阴":"陰","阵":"陣","阶":"階","际":"際","陆":"陸","陇":"隴","陈":"陳","陉":"陘","陕":"陝","陧":"隉","陨":"隕","险":"險","随":"隨","隐":"隱","隶":"隸","隽":"雋","难":"難","雏":"雛","雠":"讎","雳":"靂","雾":"霧","霁":"霽","霉":"黴","霭":"靄","靓":"靚","静":"靜","靥":"靨","鞑":"韃","鞒":"鞽","鞯":"韉","韦":"韋","韧":"韌","韨":"韍","韩":"韓","韪":"韙","韫":"韞","韬":"韜","韵":"韻","页":"頁","顶":"頂","顷":"頃","顸":"頇","项":"項","顺":"順","须":"須","顼":"頊","顽":"頑","顾":"顧","顿":"頓","颀":"頎","颁":"頒","颂":"頌","颃":"頏","预":"預","颅":"顱","领":"領","颇":"頗","颈":"頸","颉":"頡","颊":"頰","颋":"頲","颌":"頜","颍":"潁","颎":"熲","颏":"頦","颐":"頤","频":"頻","颒":"頮","颓":"頹","颔":"頷","颕":"頴","颖":"穎","颗":"顆","题":"題","颙":"顒","颚":"顎","颛":"顓","颜":"顏","额":"額","颞":"顳","颟":"顢","颠":"顛","颡":"顙","颢":"顥","颣":"纇","颤":"顫","颥":"顬","颦":"顰","颧":"顴","风":"風","飏":"颺","飐":"颭","飑":"颮","飒":"颯","飓":"颶","飔":"颸","飕":"颼","飖":"颻","飗":"飀","飘":"飄","飙":"飆","飚":"飈","飞":"飛","飨":"饗","餍":"饜","饤":"飣","饥":"飢","饦":"飥","饧":"餳","饨":"飩","饩":"餼","饪":"飪","饫":"飫","饬":"飭","饭":"飯","饮":"飲","饯":"餞","饰":"飾","饱":"飽","饲":"飼","饳":"飿","饴":"飴","饵":"餌","饶":"饒","饷":"餉","饸":"餄","饹":"餎","饺":"餃","饻":"餏","饼":"餅","饽":"餑","饾":"餖","饿":"餓","馀":"餘","馁":"餒","馂":"餕","馃":"餜","馄":"餛","馅":"餡","馆":"館","馇":"餷","馈":"饋","馉":"餶","馊":"餿","馋":"饞","馌":"饁","馍":"饃","馎":"餺","馏":"餾","馐":"饈","馑":"饉","馒":"饅","馓":"饊","馔":"饌","馕":"饢","马":"馬","驭":"馭","驮":"馱","驯":"馴","驰":"馳","驱":"驅","驲":"馹","驳":"駁","驴":"驢","驵":"駔","驶":"駛","驷":"駟","驸":"駙","驹":"駒","驺":"騶","驻":"駐","驼":"駝","驽":"駑","驾":"駕","驿":"驛","骀":"駘","骁":"驍","骂":"罵","骃":"駰","骄":"驕","骅":"驊","骆":"駱","骇":"駭","骈":"駢","骉":"驫","骊":"驪","骋":"騁","验":"驗","骍":"騂","骎":"駸","骏":"駿","骐":"騏","骑":"騎","骒":"騍","骓":"騅","骔":"騌","骕":"驌","骖":"驂","骗":"騙","骘":"騭","骙":"騤","骚":"騷","骛":"騖","骜":"驁","骝":"騮","骞":"騫","骟":"騸","骠":"驃","骡":"騾","骢":"驄","骣":"驏","骤":"驟","骥":"驥","骦":"驦","骧":"驤","髅":"髏","髋":"髖","髌":"髕","鬓":"鬢","魇":"魘","魉":"魎","鱼":"魚","鱽":"魛","鱾":"魢","鱿":"魷","鲀":"魨","鲁":"魯","鲂":"魴","鲄":"魺","鲅":"鮁","鲆":"鮃","鲇":"鮎","鲈":"鱸","鲉":"鮋","鲊":"鮓","鲋":"鮒","鲌":"鮊","鲍":"鮑","鲎":"鱟","鲏":"鮍","鲐":"鮐","鲑":"鮭","鲒":"鮚","鲔":"鮪","鲕":"鮞","鲖":"鮦","鲗":"鰂","鲘":"鮜","鲙":"鱠","鲚":"鱭","鲛":"鮫","鲜":"鮮","鲝":"鮺","鲞":"鯗","鲟":"鱘","鲠":"鯁","鲡":"鱺","鲢":"鰱","鲣":"鰹","鲤":"鯉","鲥":"鰣","鲦":"鰷","鲧":"鯀","鲨":"鯊","鲩":"鯇","鲪":"鮶","鲫":"鯽","鲬":"鯒","鲭":"鯖","鲮":"鯪","鲯":"鯕","鲰":"鯫","鲱":"鯡","鲲":"鯤","鲳":"鯧","鲴":"鯝","鲵":"鯢","鲷":"鯛","鲸":"鯨","鲹":"鯵","鲺":"鯴","鲻":"鯔","鲼":"鱝","鲽":"鰈","鲾":"鰏","鲿":"鱨","鳀":"鯷","鳁":"鰮","鳂":"鰃","鳃":"鰓","鳄":"鱷","鳅":"鰍","鳇":"鰉","鳈":"鰁","鳉":"鱂","鳊":"鯿","鳋":"鰠","鳌":"鰲","鳍":"鰭","鳎":"鰨","鳏":"鰥","鳐":"鰩","鳑":"鰟","鳒":"鰜","鳓":"鰳","鳔":"鰾","鳕":"鱈","鳖":"鱉","鳗":"鰻","鳘":"鰵","鳙":"鱅","鳛":"鰼","鳜":"鱖","鳝":"鱔","鳞":"鱗","鳟":"鱒","鳠":"鱯","鳡":"鱤","鳢":"鱧","鳣":"鱣","鸟":"鳥","鸠":"鳩","鸡":"雞","鸢":"鳶","鸣":"鳴","鸤":"鳲","鸥":"鷗","鸦":"鴉","鸧":"鶬","鸨":"鴇","鸩":"鴆","鸪":"鴣","鸫":"鶇","鸬":"鸕","鸭":"鴨","鸮":"鴞","鸯":"鴦","鸰":"鴒","鸱":"鴟","鸲":"鴝","鸳":"鴛","鸴":"鷽","鸵":"鴕","鸶":"鷥","鸷":"鷙","鸸":"鴯","鸹":"鴰","鸺":"鵂","鸻":"鴴","鸼":"鵃","鸽":"鴿","鸾":"鸞","鸿":"鴻","鹀":"鵐","鹁":"鵓","鹂":"鸝","鹃":"鵑","鹄":"鵠","鹅":"鵝","鹆":"鵒","鹇":"鷳","鹈":"鵜","鹉":"鵡","鹊":"鵲","鹋":"鶓","鹌":"鵪","鹍":"鵾","鹎":"鵯","鹏":"鵬","鹐":"鵮","鹑":"鶉","鹒":"鶊","鹓":"鵷","鹔":"鷫","鹕":"鶘","鹖":"鶡","鹗":"鶚","鹘":"鶻","鹚":"鶿","鹛":"鶥","鹜":"鶩","鹝":"鷊","鹞":"鷂","鹟":"鶲","鹠":"鶹","鹡":"鶺","鹢":"鷁","鹣":"鶼","鹤":"鶴","鹦":"鸚","鹧":"鷓","鹨":"鷚","鹩":"鷯","鹪":"鷦","鹫":"鷲","鹬":"鷸","鹭":"鷺","鹯":"鸇","鹰":"鷹","鹱":"鸌","鹲":"鸏","鹳":"鸛","鹴":"鸘","鹾":"鹺","麦":"麥","麸":"麩","黄":"黃","黉":"黌","黡":"黶","黩":"黷","黪":"黲","黾":"黽","鼋":"黿","鼍":"鼉","鼗":"鞀","鼹":"鼴","齄":"齇","齐":"齊","齑":"齏","齿":"齒","龀":"齔","龁":"齕","龂":"齗","龃":"齟","龄":"齡","龅":"齙","龆":"齠","龇":"齜","龈":"齦","龉":"齬","龊":"齪","龋":"齲","龌":"齷","龙":"龍","龚":"龔","龛":"龕","龟":"龜"
  };

  let result = "";
  for (let i = 0; i < text.length; i++) {
    let char = text[i];
    result += s2t[char] || char; 
  }

  result = result
    .replace(/我/g, 'う')
    .replace(/的/g, 'ン')
    .replace(/一/g, 'へ');

  return result;
}

// ================= 统一的高优系统通知 + 网页内横幅 =================
function pushNotification(title, body, avatarUrl) {
  // 1. 先尝试发系统通知（适合在后台/息屏时）
  if (state.settings && state.settings.pushEnabled && Notification.permission === "granted") {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready.then(function(reg) {
        reg.showNotification(title, {
          body: body,
          icon: avatarUrl || "./icon.png",
          badge: "./icon.png",
          vibrate: [200, 100, 200],
          tag: 'msg-' + Date.now()
        });
      }).catch(function(err) {});
    }
  }

    // 2. 👇 核心：只要网页处于前台（即使你在聊天界面），强行在网页内部弹出一个横幅！
  if (document.visibilityState === 'visible') {
    let banner = document.getElementById('customNotifyBanner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'customNotifyBanner';
      // 核心改动：使用 opacity 控制显隐，用 fixed 绝对定位防止被挤压
      banner.style.cssText = 'position:fixed; top:60px; left:50%; transform:translateX(-50%); background:rgba(255,255,255,0.98); backdrop-filter:blur(10px); box-shadow:0 10px 30px rgba(0,0,0,0.15); border-radius:16px; padding:12px 16px; width:85%; max-width:340px; z-index:9999999; display:flex; align-items:center; gap:12px; transition:opacity 0.3s ease, top 0.3s ease; border:1px solid rgba(0,0,0,0.05); cursor:pointer; opacity:0; pointer-events:none;';
      
      banner.onclick = function() {
        this.style.opacity = '0';
        this.style.top = '40px';
        this.style.pointerEvents = 'none';
        if (state.currentChatId) openChat(state.currentChatId);
      };
      document.body.appendChild(banner);
    }
    
    banner.innerHTML = `
      <img src="${avatarUrl || './icon.png'}" style="width:44px; height:44px; border-radius:50%; object-fit:cover;">
      <div style="flex:1; min-width:0;">
        <div style="font-size:15px; font-weight:600; color:#1d1d1f; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${title}</div>
        <div style="font-size:13px; color:#666; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; margin-top:2px;">${body}</div>
      </div>
    `;
    
    // 强制重绘后显示
    setTimeout(() => {
      banner.style.opacity = '1';
      banner.style.top = '60px';
      banner.style.pointerEvents = 'auto';
    }, 20);
    
    // 清除旧定时器，3秒后自动隐藏
    if (window._bannerTimer) clearTimeout(window._bannerTimer);
    window._bannerTimer = setTimeout(() => {
      banner.style.opacity = '0';
      banner.style.top = '40px';
      banner.style.pointerEvents = 'none';
    }, 3000);
  }
}

// ================= 统一的字卡获取总闸 =================
function getUsableCards(dreamId) {
  // 获取所有被屏蔽的分类
  const blockedCats = (state.categories || []).filter(cat => cat.blocked).map(cat => cat.id);
  
  return state.cards.filter(c => {
    // 1. 归属过滤
    if ((c.dreamId || 'all') !== 'all' && c.dreamId !== dreamId) return false;
    // 2. 内容过滤
    if (!c.text || typeof c.text !== 'string') return false;
    const trimmed = c.text.trim();
    if (trimmed.length === 0) return false;
    if (/[\u200B-\u200D\uFEFF\uFFFD\u25A0\u25A1\uFFFC]/.test(trimmed)) return false;
    // 3. 单张卡屏蔽过滤
    if (c.blocked) return false;
    // 4. 分类屏蔽过滤（核心！）
    if (c.cat && blockedCats.includes(c.cat)) return false;
    
    return true;
  });
}
