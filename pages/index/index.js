// pages/index/index.js

const DEFAULT_PROFILE = {
  gender: 'male',
  age: 25,
  height: 175,
  weight: 75.0,
  targetWeight: 68.0,
  activity: 1.375, // 轻度运动
  speed: 500, // 标准减脂
  budget: 1800
};

Page({
  data: {
    // 导航 Tab
    currentTab: 'today',
    
    // 账户管理
    accounts: [],
    currentAccountId: '',
    currentAccount: {},
    otherAccounts: [],
    availableAvatars: ['👦', '👧', '👨', '👩', '👵', '👴', '🦖', '🐱', '🐶', '🥑'],
    newAccountForm: {
      name: '',
      avatar: '👦'
    },

    // 列表源
    genderList: ['男 (Male)', '女 (Female)'],
    genderIndex: 0,
    activityList: ['久坐不动', '轻度运动 (每周1-3次)', '中度运动 (每周3-5次)', '重度运动 (每周6-7次)'],
    activityIndex: 1,
    speedList: ['温和减脂 (300 kcal/日)', '标准减脂 (500 kcal/日)', '极速减脂 (750 kcal/日)'],
    speedIndex: 1,
    mealList: ['早餐', '午餐', '晚餐', '加餐/零食'],
    mealIndex: 1,

    // 当前活跃账户的身体数据与计算结果 (以下数据会在账号切换时动态覆写)
    profile: { ...DEFAULT_PROFILE },
    showResults: false,
    results: {
      bmi: 0,
      bmr: 0,
      tdee: 0,
      budget: 1800,
      bmiTag: '正常',
      bmiTagClass: 'badge-normal'
    },

    // 喝水追踪
    water: {
      current: 0,
      target: 2000
    },
    waterHeightPercent: 0,

    // 间歇断食
    fasting: {
      isActive: false,
      planHours: 16,
      startTime: null,
      endTime: null
    },
    fastingStateLabel: '未开始',
    countdownText: '00:00:00',
    fastingTimeTypeLabel: '断食倒计时',
    fastingStartTimeStr: '--:--',
    fastingEndTimeStr: '--:--',
    fastingElapsedHours: -1, 

    // 历史日志
    logs: [],
    weightLossSummary: '累计减重: 0.0 kg',

    // 今日快捷状态
    todayIntake: 0,
    todayBurn: 0,
    todayWeight: '--.-',
    remainingCalorie: 1800,

    // 弹出弹窗控制 ('', 'food', 'exercise', 'weight', 'account')
    activeModal: '',
    foodForm: {
      name: '',
      calories: ''
    },
    exerciseForm: {
      name: '',
      calories: '',
      duration: ''
    },
    weightForm: {
      value: '',
      bodyfat: ''
    }
  },

  // 页面生命周期
  onLoad() {
    this.loadState();
    this.updateTodayDashboard();
    this.resumeFastingTimer();
  },

  onReady() {
    // 渲染今日卡路里圆盘
    this.drawCalorieRing();
  },

  // ==========================================
  // 核心 1: 数据持久化与演示数据 (重构为多账号架构)
  // ==========================================
  loadState() {
    try {
      const saved = wx.getStorageSync('litefit_miniapp_state');
      if (saved && saved.accounts && saved.accounts.length > 0) {
        const accounts = saved.accounts;
        const currentAccountId = saved.currentAccountId || accounts[0].id;
        
        this.setData({
          accounts: accounts,
          currentAccountId: currentAccountId
        });

        // 载入当前账号的专有数据
        this.activateAccountData(currentAccountId);
      } else {
        // 无数据，则生成初始演示账号数据
        this.initDemoData();
      }
    } catch (e) {
      console.error('获取缓存失败，重置为默认值。', e);
      this.initDemoData();
    }
  },

  // 将当前界面的数据同步保存回 accounts 账户数组，并存入 LocalStorage
  saveState() {
    try {
      const accounts = this.data.accounts;
      const currentId = this.data.currentAccountId;
      
      const accountIndex = accounts.findIndex(acc => acc.id === currentId);
      if (accountIndex !== -1) {
        // 将活跃数据打包同步进账户节点
        accounts[accountIndex].profile = this.data.profile;
        accounts[accountIndex].water = this.data.water;
        accounts[accountIndex].fasting = this.data.fasting;
        accounts[accountIndex].logs = this.data.logs;
      }

      const stateToSave = {
        accounts: accounts,
        currentAccountId: currentId
      };
      wx.setStorageSync('litefit_miniapp_state', stateToSave);
      
      // 更新当前账户的显示信息
      if (accountIndex !== -1) {
        const curAcc = accounts[accountIndex];
        const otherAccs = accounts.filter(acc => acc.id !== currentId);
        this.setData({
          currentAccount: curAcc,
          otherAccounts: otherAccs
        });
      }
    } catch (e) {
      console.error('写入缓存失败', e);
    }
  },

  // 载入特定账户的数据到当前页面上下文
  activateAccountData(accountId) {
    const acc = this.data.accounts.find(a => a.id === accountId);
    if (!acc) return;

    const profile = acc.profile || { ...DEFAULT_PROFILE };
    const water = acc.water || { current: 0, target: 2000 };
    const fasting = acc.fasting || { isActive: false, planHours: 16, startTime: null, endTime: null };
    const logs = acc.logs || [];

    // 初始化下拉菜单的 Index
    const genderIdx = profile.gender === 'female' ? 1 : 0;
    
    let actIdx = 1;
    const actVal = parseFloat(profile.activity);
    if (actVal === 1.2) actIdx = 0;
    else if (actVal === 1.375) actIdx = 1;
    else if (actVal === 1.55) actIdx = 2;
    else if (actVal === 1.725) actIdx = 3;

    let spdIdx = 1;
    const spdVal = parseInt(profile.speed);
    if (spdVal === 300) spdIdx = 0;
    else if (spdVal === 500) spdIdx = 1;
    else if (spdVal === 750) spdIdx = 2;

    const otherAccs = this.data.accounts.filter(a => a.id !== accountId);

    this.setData({
      profile,
      water,
      fasting,
      logs,
      genderIndex: genderIdx,
      activityIndex: actIdx,
      speedIndex: spdIdx,
      currentAccount: acc,
      otherAccounts: otherAccs
    });

    // 重新展现健康计算器的指标
    if (profile.bmi) {
      this.setData({
        showResults: true,
        results: {
          bmi: profile.bmi,
          bmr: profile.bmr,
          tdee: profile.tdee,
          budget: profile.budget,
          bmiTag: this.getBMITag(profile.bmi),
          bmiTagClass: this.getBMITagClass(profile.bmi)
        }
      });
    } else {
      this.setData({
        showResults: false
      });
    }
  },

  // 初始化带有演示数据的默认首账号
  initDemoData() {
    const demoLogs = [];
    const today = new Date();
    
    // 生成过去 7 天的体重、饮食、运动演示数据
    for (let i = 7; i >= 1; i--) {
      const date = new Date(today);
      date.setDate(today.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      const timestamp = new Date(`${dateStr}T12:00:00`).getTime();
      const timeStr = `${date.getMonth() + 1}月${date.getDate()}日 12:00`;
      
      // 递减体重数据
      const calculatedWeight = parseFloat((75.0 - (7 - i) * 0.2 + (Math.random() * 0.2 - 0.1)).toFixed(1));
      demoLogs.push({
        id: `demo-w-${i}`,
        type: 'weight',
        timestamp: timestamp - 4 * 3600 * 1000, 
        timeStr: `${date.getMonth() + 1}月${date.getDate()}日 08:00`,
        value: calculatedWeight,
        extra: null
      });

      // 每日饮食
      const intakeCal = Math.round(1750 + (Math.random() * 200 - 100));
      demoLogs.push({
        id: `demo-f-${i}`,
        type: 'food',
        timestamp: timestamp,
        timeStr: timeStr,
        value: intakeCal,
        extra: '午餐/演示数据'
      });

      // 每日运动
      const burnCal = Math.round(300 + (Math.random() * 150 - 75));
      demoLogs.push({
        id: `demo-e-${i}`,
        type: 'exercise',
        timestamp: timestamp + 7 * 3600 * 1000, 
        timeStr: `${date.getMonth() + 1}月${date.getDate()}日 19:00`,
        value: burnCal,
        extra: '慢跑/演示数据'
      });
    }

    const defaultAccount = {
      id: 'default',
      name: '我的减脂账号',
      avatar: '👦',
      profile: { ...DEFAULT_PROFILE },
      logs: demoLogs,
      water: { current: 0, target: 2000 },
      fasting: { isActive: false, planHours: 16, startTime: null, endTime: null }
    };

    this.setData({
      accounts: [defaultAccount],
      currentAccountId: 'default',
      currentAccount: defaultAccount,
      otherAccounts: []
    });
    
    // 写入活跃账号的上下文
    this.activateAccountData('default');
    this.saveState();
  },

  // ==========================================
  // 核心 2: 成员账号管理功能
  // ==========================================
  
  // 选择新账号头像
  selectNewAccountAvatar(e) {
    const avatar = e.currentTarget.dataset.avatar;
    this.setData({
      'newAccountForm.avatar': avatar
    });
  },

  // 创建并保存新账户成员
  submitNewAccount() {
    const name = this.data.newAccountForm.name.trim();
    if (!name) {
      wx.showToast({ title: '请输入成员昵称', icon: 'none' });
      return;
    }

    const newId = `account-${Date.now()}`;
    const newAcc = {
      id: newId,
      name: name,
      avatar: this.data.newAccountForm.avatar,
      profile: { ...DEFAULT_PROFILE },
      water: { current: 0, target: 2000 },
      fasting: { isActive: false, planHours: 16, startTime: null, endTime: null },
      logs: [] // 初始无记录
    };

    // 先同步当前正在使用的数据
    this.saveState();

    // 塞入新的账号列表并切换
    const updatedAccounts = [...this.data.accounts, newAcc];
    this.setData({
      accounts: updatedAccounts,
      currentAccountId: newId,
      activeModal: '',
      'newAccountForm.name': '',
      'newAccountForm.avatar': '👦'
    });

    this.activateAccountData(newId);
    this.saveState();
    this.updateTodayDashboard();

    wx.showToast({
      title: '账户创建并切换',
      icon: 'success'
    });
  },

  // 切换活跃成员账号
  switchAccount(e) {
    const id = e.currentTarget.dataset.id;
    // 切换前先保存当前账户最新更改
    this.saveState();

    // 重置并关闭前一个账户运行中的断食倒计时定时器
    clearInterval(this.fastingTimerInterval);

    // 切换账号指针并载入
    this.setData({
      currentAccountId: id
    });
    this.activateAccountData(id);
    
    // 自动重绘当前 Tab 下的内容
    this.updateTodayDashboard();
    this.resumeFastingTimer();

    wx.showToast({
      title: '已切换账户成员',
      icon: 'success'
    });
  },

  // 删除家庭账户成员
  deleteAccount(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '删除账户',
      content: '确定要彻底删除该账户吗？该成员下的全部称重与卡路里记录将被清空且无法找回。',
      success: (res) => {
        if (res.confirm) {
          const updated = this.data.accounts.filter(a => a.id !== id);
          this.setData({
            accounts: updated
          });
          this.saveState();
          wx.showToast({ title: '账户已删除' });
        }
      }
    });
  },

  // ==========================================
  // 核心 3: 今日概览计算逻辑与喝水打卡
  // ==========================================
  updateTodayDashboard() {
    const today = new Date().toDateString();
    let todayIntake = 0;
    let todayBurn = 0;
    let todayWeight = '--.-';

    this.data.logs.forEach(log => {
      const logDate = new Date(log.timestamp).toDateString();
      if (logDate === today) {
        if (log.type === 'food') {
          todayIntake += log.value;
        } else if (log.type === 'exercise') {
          todayBurn += log.value;
        } else if (log.type === 'weight') {
          todayWeight = log.value.toFixed(1);
        }
      }
    });

    if (todayWeight === '--.-') {
      const weightLogs = this.data.logs.filter(log => log.type === 'weight');
      if (weightLogs.length > 0) {
        weightLogs.sort((a, b) => b.timestamp - a.timestamp);
        todayWeight = weightLogs[0].value.toFixed(1);
      }
    }

    const budget = this.data.profile.budget || 1800;
    const remainingCalorie = budget - todayIntake + todayBurn;
    const waterHeight = Math.min(100, (this.data.water.current / this.data.water.target) * 100);

    this.setData({
      todayIntake,
      todayBurn,
      todayWeight,
      remainingCalorie,
      waterHeightPercent: waterHeight
    });

    this.calculateWeightLossSummary();

    if (this.data.currentTab === 'today') {
      this.drawCalorieRing();
    }
  },

  calculateWeightLossSummary() {
    const weightLogs = this.data.logs
      .filter(log => log.type === 'weight')
      .sort((a, b) => a.timestamp - b.timestamp);

    let summaryText = '累计减重: 0.0 kg';
    if (weightLogs.length >= 2) {
      const startW = weightLogs[0].value;
      const currentW = weightLogs[weightLogs.length - 1].value;
      const diff = (startW - currentW).toFixed(1);
      if (diff >= 0) {
        summaryText = `累计减重: ${diff} kg`;
      } else {
        summaryText = `累计增重: ${Math.abs(diff)} kg`;
      }
    }
    this.setData({ weightLossSummary: summaryText });
  },

  drinkWater() {
    const newCurrent = this.data.water.current + 250;
    const target = this.data.water.target;

    this.setData({
      'water.current': newCurrent,
      waterHeightPercent: Math.min(100, (newCurrent / target) * 100)
    });

    if (newCurrent >= target && newCurrent - 250 < target) {
      wx.showToast({
        title: '恭喜！水分补给完成',
        icon: 'success',
        duration: 2000
      });
    }

    this.saveState();
  },

  resetWater() {
    this.setData({
      'water.current': 0,
      waterHeightPercent: 0
    });
    this.saveState();
  },

  // ==========================================
  // 核心 4: 间歇性断食 (Fasting) 计时
  // ==========================================
  changeFastingPlan(e) {
    if (this.data.fasting.isActive) {
      wx.showModal({
        title: '提示',
        content: '断食进行中，不能切换方案。若需要请先结束当前断食。',
        showCancel: false
      });
      return;
    }
    const hours = parseInt(e.currentTarget.dataset.hours);
    this.setData({
      'fasting.planHours': hours
    });
    this.saveState();
  },

  toggleFasting() {
    if (!this.data.fasting.isActive) {
      const startTime = Date.now();
      const planHours = this.data.fasting.planHours;
      const endTime = startTime + planHours * 3600 * 1000;

      this.setData({
        'fasting.isActive': true,
        'fasting.startTime': startTime,
        'fasting.endTime': endTime,
        fastingStartTimeStr: this.formatTimeStr(new Date(startTime)),
        fastingEndTimeStr: this.formatTimeStr(new Date(endTime))
      });

      this.saveState();
      this.startFastingCountdownLoop();
    } else {
      wx.showModal({
        title: '结束断食',
        content: '确定要提前结束本次断食吗？',
        success: (res) => {
          if (res.confirm) {
            this.endFastingProcess();
          }
        }
      });
    }
  },

  endFastingProcess() {
    clearInterval(this.fastingTimerInterval);

    const now = Date.now();
    const elapsedMs = now - this.data.fasting.startTime;
    const elapsedHours = elapsedMs / (3600 * 1000);
    const targetHours = this.data.fasting.planHours;
    const successRatio = elapsedHours / targetHours;

    const formattedElapsed = this.formatElapsedHours(elapsedMs);
    let msg = `您本次断食持续了 ${formattedElapsed}。`;

    if (successRatio >= 1) {
      msg += `\n太棒了！您超额完成了本次断食目标！🎉`;
      wx.showToast({
        title: '断食圆满达成！',
        icon: 'success',
        duration: 2500
      });
    } else {
      msg += `\n已完成目标的 ${(successRatio * 100).toFixed(0)}%。下次继续努力！💪`;
    }

    wx.showModal({
      title: '断食结束总结',
      content: msg,
      showCancel: false
    });

    const newLogs = [...this.data.logs];
    const timestamp = Date.now();
    newLogs.push({
      id: `fasting-${timestamp}`,
      type: 'exercise',
      timestamp: timestamp,
      timeStr: this.formatDateStr(new Date(timestamp)),
      value: Math.round(elapsedHours * 40),
      extra: `间歇断食 (${targetHours}小时方案，实际持续 ${formattedElapsed})`
    });

    this.setData({
      logs: newLogs,
      'fasting.isActive': false,
      'fasting.startTime': null,
      'fasting.endTime': null,
      fastingStateLabel: '未开始',
      countdownText: '00:00:00',
      fastingTimeTypeLabel: '断食倒计时',
      fastingElapsedHours: -1
    });

    this.saveState();
    this.updateTodayDashboard();

    if (this.data.currentTab === 'fasting') {
      this.drawFastingRing(0);
    }
  },

  resumeFastingTimer() {
    if (this.data.fasting.isActive) {
      this.setData({
        fastingStartTimeStr: this.formatTimeStr(new Date(this.data.fasting.startTime)),
        fastingEndTimeStr: this.formatTimeStr(new Date(this.data.fasting.endTime))
      });
      this.startFastingCountdownLoop();
    }
  },

  startFastingCountdownLoop() {
    clearInterval(this.fastingTimerInterval);
    this.updateFastingCountdown();
    this.fastingTimerInterval = setInterval(() => {
      this.updateFastingCountdown();
    }, 1000);
  },

  updateFastingCountdown() {
    if (!this.data.fasting.isActive) return;

    const now = Date.now();
    const startTime = this.data.fasting.startTime;
    const endTime = this.data.fasting.endTime;
    const targetDurationMs = endTime - startTime;

    const elapsedMs = Math.max(0, now - startTime);
    const remainingMs = Math.max(0, endTime - now);

    const elapsedHours = elapsedMs / (3600 * 1000);

    let countdownText = '';
    let stateLabel = '断食中';
    let timeTypeLabel = '断食倒计时';

    if (remainingMs > 0) {
      countdownText = this.formatMsToHMS(remainingMs);
      stateLabel = '断食中';
      timeTypeLabel = '距进食区间还有';
    } else {
      const excessMs = now - endTime;
      countdownText = this.formatMsToHMS(excessMs);
      stateLabel = '超额断食';
      timeTypeLabel = '已超额持续';
    }

    let progressPercent = elapsedMs / targetDurationMs;
    if (progressPercent > 1) progressPercent = 1;

    this.setData({
      countdownText,
      fastingStateLabel: stateLabel,
      fastingTimeTypeLabel: timeTypeLabel,
      fastingElapsedHours: elapsedHours
    });

    if (this.data.currentTab === 'fasting') {
      this.drawFastingRing(progressPercent);
    }
  },

  // ==========================================
  // 核心 5: 快捷打卡记录
  // ==========================================
  openModal(e) {
    const modalType = e.currentTarget.dataset.modal;
    this.setData({
      activeModal: modalType
    });
  },

  closeModal() {
    this.setData({
      activeModal: ''
    });
  },

  onInput(e) {
    const field = e.currentTarget.dataset.field;
    this.setData({
      [field]: e.detail.value
    });
  },

  onMealChange(e) {
    this.setData({
      mealIndex: parseInt(e.detail.value)
    });
  },

  submitFood() {
    const cals = parseInt(this.data.foodForm.calories);
    if (isNaN(cals) || cals <= 0) {
      wx.showToast({ title: '请输入正确卡路里', icon: 'none' });
      return;
    }
    const desc = this.data.foodForm.name.trim();
    const mealName = this.data.mealList[this.data.mealIndex];
    const extra = desc ? `${mealName} (${desc})` : mealName;

    const timestamp = Date.now();
    const newLogs = [...this.data.logs];
    newLogs.push({
      id: `food-${timestamp}`,
      type: 'food',
      timestamp,
      timeStr: this.formatDateStr(new Date(timestamp)),
      value: cals,
      extra
    });

    this.setData({
      logs: newLogs,
      activeModal: '',
      'foodForm.name': '',
      'foodForm.calories': ''
    });

    this.saveState();
    this.updateTodayDashboard();
    wx.showToast({ title: '记录成功', icon: 'success' });
  },

  submitExercise() {
    const cals = parseInt(this.data.exerciseForm.calories);
    if (isNaN(cals) || cals <= 0) {
      wx.showToast({ title: '请输入正确消耗量', icon: 'none' });
      return;
    }
    const name = this.data.exerciseForm.name.trim();
    if (!name) {
      wx.showToast({ title: '请输入运动名称', icon: 'none' });
      return;
    }
    const dur = this.data.exerciseForm.duration;
    const extra = dur ? `${name} (时长 ${dur} 分钟)` : name;

    const timestamp = Date.now();
    const newLogs = [...this.data.logs];
    newLogs.push({
      id: `exer-${timestamp}`,
      type: 'exercise',
      timestamp,
      timeStr: this.formatDateStr(new Date(timestamp)),
      value: cals,
      extra
    });

    this.setData({
      logs: newLogs,
      activeModal: '',
      'exerciseForm.name': '',
      'exerciseForm.calories': '',
      'exerciseForm.duration': ''
    });

    this.saveState();
    this.updateTodayDashboard();
    wx.showToast({ title: '记录成功', icon: 'success' });
  },

  submitWeight() {
    const val = parseFloat(this.data.weightForm.value);
    if (isNaN(val) || val <= 10) {
      wx.showToast({ title: '请输入正确体重', icon: 'none' });
      return;
    }
    const bodyfat = this.data.weightForm.bodyfat;
    const extra = bodyfat ? `体脂率: ${bodyfat}%` : null;

    const timestamp = Date.now();
    const newLogs = [...this.data.logs];
    newLogs.push({
      id: `weight-${timestamp}`,
      type: 'weight',
      timestamp,
      timeStr: this.formatDateStr(new Date(timestamp)),
      value: val,
      extra
    });

    const newProfile = { ...this.data.profile, weight: val };

    this.setData({
      logs: newLogs,
      profile: newProfile,
      activeModal: '',
      'weightForm.value': '',
      'weightForm.bodyfat': ''
    });

    this.saveState();
    
    this.recalculateProfileData();
    this.updateTodayDashboard();
    
    wx.showToast({ title: '记录成功', icon: 'success' });
  },

  deleteLog(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '删除记录',
      content: '确定要删除此条记录吗？',
      success: (res) => {
        if (res.confirm) {
          const filtered = this.data.logs.filter(log => log.id !== id);
          this.setData({ logs: filtered });
          this.saveState();
          this.updateTodayDashboard();
          
          if (this.data.currentTab === 'analytics') {
            this.drawWeightTrend();
            this.drawCalorieComparison();
          }
        }
      }
    });
  },

  // ==========================================
  // 核心 6: 减脂计算器公式
  // ==========================================
  calculateProfile() {
    const prof = this.data.profile;
    const age = parseInt(prof.age);
    const height = parseInt(prof.height);
    const weight = parseFloat(prof.weight);
    const targetW = parseFloat(prof.targetWeight);
    
    if (isNaN(age) || isNaN(height) || isNaN(weight) || isNaN(targetW)) {
      wx.showToast({ title: '请填写正确的身体数据', icon: 'none' });
      return;
    }

    const heightM = height / 100;
    const bmi = parseFloat((weight / (heightM * heightM)).toFixed(1));

    let bmr = 0;
    if (prof.gender === 'male') {
      bmr = 10 * weight + 6.25 * height - 5 * age + 5;
    } else {
      bmr = 10 * weight + 6.25 * height - 5 * age - 161;
    }
    bmr = Math.round(bmr);

    const tdee = Math.round(bmr * parseFloat(prof.activity));

    let budget = tdee - parseInt(prof.speed);
    const minHealthy = Math.round(bmr * 0.9);
    if (budget < minHealthy) budget = minHealthy;

    const newProfile = {
      ...prof,
      bmi,
      bmr,
      tdee,
      budget
    };

    this.setData({
      profile: newProfile,
      showResults: true,
      results: {
        bmi,
        bmr,
        tdee,
        budget,
        bmiTag: this.getBMITag(bmi),
        bmiTagClass: this.getBMITagClass(bmi)
      }
    });

    this.saveState();
    this.updateTodayDashboard();
    
    wx.showToast({
      title: '计算成功',
      icon: 'success'
    });
  },

  recalculateProfileData() {
    const prof = this.data.profile;
    if (!prof.height || !prof.age || !prof.gender) return;

    const heightM = prof.height / 100;
    const bmi = parseFloat((prof.weight / (heightM * heightM)).toFixed(1));

    let bmr = 0;
    if (prof.gender === 'male') {
      bmr = 10 * prof.weight + 6.25 * prof.height - 5 * prof.age + 5;
    } else {
      bmr = 10 * prof.weight + 6.25 * prof.height - 5 * prof.age - 161;
    }
    bmr = Math.round(bmr);
    const tdee = Math.round(bmr * parseFloat(prof.activity));
    let budget = tdee - parseInt(prof.speed);
    const minHealthy = Math.round(bmr * 0.9);
    if (budget < minHealthy) budget = minHealthy;

    const newProfile = {
      ...prof,
      bmi,
      bmr,
      tdee,
      budget
    };

    this.setData({
      profile: newProfile,
      results: {
        bmi,
        bmr,
        tdee,
        budget,
        bmiTag: this.getBMITag(bmi),
        bmiTagClass: this.getBMITagClass(bmi)
      }
    });

    this.saveState();
  },

  getBMITag(bmi) {
    if (bmi < 18.5) return '体重过轻';
    if (bmi >= 18.5 && bmi < 24) return '健康正常';
    if (bmi >= 24 && bmi < 28) return '超重';
    return '肥胖度高';
  },

  getBMITagClass(bmi) {
    if (bmi < 18.5) return 'badge-underweight';
    if (bmi >= 18.5 && bmi < 24) return 'badge-normal';
    if (bmi >= 24 && bmi < 28) return 'badge-overweight';
    return 'badge-obese';
  },

  // ==========================================
  // 核心 7: 零依赖自研 Canvas 2D 绘图
  // ==========================================
  drawCalorieRing() {
    const query = wx.createSelectorQuery();
    query.select('#calorieCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        if (!res || !res[0]) return;
        const canvas = res[0].node;
        const ctx = canvas.getContext('2d');
        const dpr = wx.getSystemInfoSync().pixelRatio;
        
        const width = res[0].width;
        const height = res[0].height;
        canvas.width = width * dpr;
        canvas.height = height * dpr;
        ctx.scale(dpr, dpr);

        const centerX = width / 2;
        const centerY = height / 2;
        const radius = 76; 
        
        ctx.clearRect(0, 0, width, height);

        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, 2 * Math.PI);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.lineWidth = 12;
        ctx.stroke();

        const netIntake = Math.max(0, this.data.todayIntake - this.data.todayBurn);
        let pct = netIntake / (this.data.profile.budget || 1800);
        if (pct > 1) pct = 1;
        if (pct < 0) pct = 0;

        if (pct > 0) {
          ctx.beginPath();
          ctx.arc(centerX, centerY, radius, -0.5 * Math.PI, (-0.5 + pct * 2) * Math.PI);
          
          const gradient = ctx.createLinearGradient(0, 0, width, height);
          gradient.addColorStop(0, '#34d399');
          gradient.addColorStop(1, '#10b981');
          
          ctx.strokeStyle = gradient;
          ctx.lineWidth = 12;
          ctx.lineCap = 'round';
          ctx.stroke();
        }
      });
  },

  drawFastingRing(pct) {
    const query = wx.createSelectorQuery();
    query.select('#fastingTimerCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        if (!res || !res[0]) return;
        const canvas = res[0].node;
        const ctx = canvas.getContext('2d');
        const dpr = wx.getSystemInfoSync().pixelRatio;
        
        const width = res[0].width;
        const height = res[0].height;
        canvas.width = width * dpr;
        canvas.height = height * dpr;
        ctx.scale(dpr, dpr);

        const centerX = width / 2;
        const centerY = height / 2;
        const radius = 95;

        ctx.clearRect(0, 0, width, height);

        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, 2 * Math.PI);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.lineWidth = 10;
        ctx.stroke();

        if (pct > 0) {
          ctx.beginPath();
          ctx.arc(centerX, centerY, radius, -0.5 * Math.PI, (-0.5 + pct * 2) * Math.PI);
          
          const gradient = ctx.createLinearGradient(0, 0, width, height);
          gradient.addColorStop(0, '#a78bfa');
          gradient.addColorStop(1, '#8b5cf6');

          ctx.strokeStyle = gradient;
          ctx.lineWidth = 10;
          ctx.lineCap = 'round';
          ctx.stroke();
        }
      });
  },

  drawWeightTrend() {
    const query = wx.createSelectorQuery();
    query.select('#weightTrendCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        if (!res || !res[0]) return;
        const canvas = res[0].node;
        const ctx = canvas.getContext('2d');
        const dpr = wx.getSystemInfoSync().pixelRatio;

        const w = res[0].width;
        const h = res[0].height;
        canvas.width = w * dpr;
        canvas.height = h * dpr;
        ctx.scale(dpr, dpr);

        ctx.clearRect(0, 0, w, h);

        const weightLogs = this.data.logs
          .filter(log => log.type === 'weight')
          .sort((a, b) => a.timestamp - b.timestamp)
          .slice(-7);

        if (weightLogs.length === 0) {
          ctx.fillStyle = '#6b7280';
          ctx.font = '12px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('暂无体重历史记录', w / 2, h / 2);
          return;
        }

        const values = weightLogs.map(log => log.value);
        const labels = weightLogs.map(log => {
          const d = new Date(log.timestamp);
          return `${d.getMonth() + 1}/${d.getDate()}`;
        });

        const maxW = Math.max(...values) + 1.0;
        const minW = Math.max(0, Math.min(...values) - 1.0);
        const diffW = maxW - minW || 1;

        const paddingLeft = 35;
        const paddingRight = 15;
        const paddingTop = 20;
        const paddingBottom = 25;
        const chartW = w - paddingLeft - paddingRight;
        const chartH = h - paddingTop - paddingBottom;

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
        ctx.lineWidth = 1;
        for (let i = 0; i <= 2; i++) {
          const y = paddingTop + (chartH / 2) * i;
          ctx.beginPath();
          ctx.moveTo(paddingLeft, y);
          ctx.lineTo(w - paddingRight, y);
          ctx.stroke();

          ctx.fillStyle = '#6b7280';
          ctx.font = '8px sans-serif';
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          const val = maxW - (diffW / 2) * i;
          ctx.fillText(val.toFixed(1), paddingLeft - 5, y);
        }

        const points = [];
        const stepX = weightLogs.length > 1 ? chartW / (weightLogs.length - 1) : chartW;

        weightLogs.forEach((log, index) => {
          const x = paddingLeft + stepX * index;
          const y = paddingTop + chartH - ((log.value - minW) / diffW) * chartH;
          points.push({ x, y });

          ctx.fillStyle = '#6b7280';
          ctx.font = '8px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillText(labels[index], x, h - paddingBottom + 5);
        });

        if (points.length > 0) {
          ctx.beginPath();
          ctx.moveTo(points[0].x, h - paddingBottom);
          points.forEach(pt => ctx.lineTo(pt.x, pt.y));
          ctx.lineTo(points[points.length - 1].x, h - paddingBottom);
          ctx.closePath();

          const fillGrad = ctx.createLinearGradient(0, paddingTop, 0, h - paddingBottom);
          fillGrad.addColorStop(0, 'rgba(236, 72, 153, 0.2)');
          fillGrad.addColorStop(1, 'rgba(236, 72, 153, 0)');
          ctx.fillStyle = fillGrad;
          ctx.fill();
        }

        ctx.beginPath();
        ctx.strokeStyle = '#ec4899';
        ctx.lineWidth = 2.5;
        points.forEach((pt, index) => {
          if (index === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();

        points.forEach((pt, index) => {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 4, 0, 2 * Math.PI);
          ctx.fillStyle = '#ec4899';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 2, 0, 2 * Math.PI);
          ctx.fillStyle = '#ffffff';
          ctx.fill();

          ctx.fillStyle = '#f9fafb';
          ctx.font = '8px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`${values[index]}kg`, pt.x, pt.y - 8);
        });
      });
  },

  drawCalorieComparison() {
    const query = wx.createSelectorQuery();
    query.select('#calorieCompareCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        if (!res || !res[0]) return;
        const canvas = res[0].node;
        const ctx = canvas.getContext('2d');
        const dpr = wx.getSystemInfoSync().pixelRatio;

        const w = res[0].width;
        const h = res[0].height;
        canvas.width = w * dpr;
        canvas.height = h * dpr;
        ctx.scale(dpr, dpr);

        ctx.clearRect(0, 0, w, h);

        const dates = [];
        const dateKeys = [];
        const today = new Date();
        
        for (let i = 6; i >= 0; i--) {
          const d = new Date(today);
          d.setDate(today.getDate() - i);
          dates.push(`${d.getMonth() + 1}/${d.getDate()}`);
          dateKeys.push(d.toDateString());
        }

        const intakeData = Array(7).fill(0);
        const burnData = Array(7).fill(0);

        this.data.logs.forEach(log => {
          const logDateStr = new Date(log.timestamp).toDateString();
          const idx = dateKeys.indexOf(logDateStr);
          if (idx !== -1) {
            if (log.type === 'food') {
              intakeData[idx] += log.value;
            } else if (log.type === 'exercise') {
              burnData[idx] += log.value;
            }
          }
        });

        const maxCal = Math.max(...intakeData, ...burnData, 1000) + 200;

        const paddingLeft = 35;
        const paddingRight = 15;
        const paddingTop = 20;
        const paddingBottom = 25;
        const chartW = w - paddingLeft - paddingRight;
        const chartH = h - paddingTop - paddingBottom;

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
        ctx.lineWidth = 1;
        for (let i = 0; i <= 3; i++) {
          const y = paddingTop + (chartH / 3) * i;
          ctx.beginPath();
          ctx.moveTo(paddingLeft, y);
          ctx.lineTo(w - paddingRight, y);
          ctx.stroke();

          ctx.fillStyle = '#6b7280';
          ctx.font = '8px sans-serif';
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          const labelVal = Math.round(maxCal - (maxCal / 3) * i);
          ctx.fillText(labelVal, paddingLeft - 5, y);
        }

        const numGroups = 7;
        const groupW = chartW / numGroups;
        const barW = Math.max(2, groupW * 0.3);

        for (let i = 0; i < 7; i++) {
          const groupCenterX = paddingLeft + groupW * i + groupW / 2;
          
          const intakeH = (intakeData[i] / maxCal) * chartH;
          const intakeX = groupCenterX - barW - 2;
          const intakeY = paddingTop + chartH - intakeH;
          
          ctx.fillStyle = '#10b981';
          this.drawRoundedRect(ctx, intakeX, intakeY, barW, intakeH, 2);
          ctx.fill();

          const burnH = (burnData[i] / maxCal) * chartH;
          const burnX = groupCenterX + 2;
          const burnY = paddingTop + chartH - burnH;
          
          ctx.fillStyle = '#8b5cf6';
          this.drawRoundedRect(ctx, burnX, burnY, barW, burnH, 2);
          ctx.fill();

          ctx.fillStyle = '#6b7280';
          ctx.font = '8px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillText(dates[i], groupCenterX, h - paddingBottom + 5);
        }
      });
  },

  drawRoundedRect(ctx, x, y, width, height, radius) {
    if (height <= 0) return;
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height);
    ctx.lineTo(x, y + height);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  },

  // ==========================================
  // 核心 8: 导航 Tab 切换 & 数据备份导出
  // ==========================================
  switchTab(e) {
    const tab = e.currentTarget.dataset.tab;
    this.setData({
      currentTab: tab
    });

    if (tab === 'today') {
      setTimeout(() => this.drawCalorieRing(), 80);
    } else if (tab === 'fasting') {
      setTimeout(() => this.updateFastingCountdown(), 80);
    } else if (tab === 'analytics') {
      setTimeout(() => {
        this.drawWeightTrend();
        this.drawCalorieComparison();
      }, 80);
    }
  },

  exportData() {
    this.saveState(); // 备份前同步保存活跃数据
    const dataStr = JSON.stringify({
      accounts: this.data.accounts,
      currentAccountId: this.data.currentAccountId
    }, null, 4);

    wx.setClipboardData({
      data: dataStr,
      success: () => {
        wx.showModal({
          title: '导出成功',
          content: '小程序全部成员健康数据已打包为 JSON 备份并自动复制到您的手机剪贴板中！您可以新建文本粘贴保存，作为备份。',
          showCancel: false
        });
      }
    });
  },

  importData() {
    wx.showModal({
      title: '导入备份数据',
      content: '请先将您的备份 JSON 文本复制到手机剪贴板中，然后点击“确定”从小程序中读取进行数据恢复。',
      success: (res) => {
        if (res.confirm) {
          wx.getClipboardData({
            success: (clipRes) => {
              try {
                const parsed = JSON.parse(clipRes.data);
                if (parsed && parsed.accounts && parsed.accounts.length > 0) {
                  wx.setStorageSync('litefit_miniapp_state', parsed);
                  wx.showToast({
                    title: '数据成功恢复',
                    icon: 'success',
                    duration: 1500
                  });
                  setTimeout(() => {
                    this.loadState();
                    this.updateTodayDashboard();
                  }, 1500);
                } else {
                  wx.showModal({
                    title: '导入失败',
                    content: '剪贴板内容非正确的减脂助手多账号备份格式，请检查。',
                    showCancel: false
                  });
                }
              } catch (err) {
                wx.showModal({
                  title: '解析出错',
                  content: '无法解析剪贴板内的文本为 JSON，请确认您复制了完整的备份代码。',
                  showCancel: false
                });
              }
            }
          });
        }
      }
    });
  },

  clearAllData() {
    wx.showModal({
      title: '警告',
      content: '该操作将彻底清空您本地保存的全部成员账户、卡路里、断食和体重历史日志，且无法恢复。是否继续？',
      success: (res) => {
        if (res.confirm) {
          wx.clearStorageSync();
          wx.showToast({ title: '数据已清空' });
          setTimeout(() => {
            this.initDemoData();
            this.updateTodayDashboard();
            if (this.data.currentTab === 'today') this.drawCalorieRing();
          }, 1000);
        }
      }
    });
  },

  // ==========================================
  // 核心 9: 辅助工具函数
  // ==========================================
  formatTimeStr(date) {
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
  },

  formatDateStr(date) {
    const month = date.getMonth() + 1;
    const day = date.getDate();
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${month}月${day}日 ${hours}:${minutes}`;
  },

  formatMsToHMS(ms) {
    const totalSecs = Math.floor(ms / 1000);
    const hours = String(Math.floor(totalSecs / 3600)).padStart(2, '0');
    const mins = String(Math.floor((totalSecs % 3600) / 60)).padStart(2, '0');
    const secs = String(totalSecs % 60).padStart(2, '0');
    return `${hours}:${secs}:${mins}`;
  },

  formatElapsedHours(ms) {
    const totalSecs = Math.floor(ms / 1000);
    const hours = Math.floor(totalSecs / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    return `${hours}小时${mins}分钟`;
  }
});
