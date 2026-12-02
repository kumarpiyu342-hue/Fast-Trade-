/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  TrendingUp, TrendingDown, DollarSign, Wallet, ShieldCheck, 
  RotateCcw, LogOut, BarChart2, Activity, Play, Award, HelpCircle, 
  Sparkles, CheckCircle2, AlertTriangle, ArrowUpRight, ArrowDownRight, Layers, Clock, Zap, Newspaper, LineChart, PieChart as PieIcon, Target, BookOpen, Trophy, Home, Cloud, Award as AwardIcon, Users, Sun, Moon, Bell, BellRing, Trash2, X
} from 'lucide-react';

import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, doc, setDoc, getDoc, collection, query, orderBy, limit, onSnapshot, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
}

interface Candle {
  o: number;
  h: number;
  l: number;
  c: number;
}

interface Stock {
  symbol: string;
  name: string;
  tvSymbol: string;
  price: number;
  open: number;
  candles: Candle[];
  tick: number;
}

interface Holding {
  qty: number;
  avgPrice: number;
  sl: number | null;
  tp: number | null;
}

interface PendingOrder {
  id: string;
  symbol: string;
  type: 'BUY' | 'SELL';
  qty: number;
  limitPrice: number;
  sl: number | null;
  tp: number | null;
  time: string;
}

interface PriceAlert {
  id: string;
  symbol: string;
  targetPrice: number;
  condition: 'ABOVE' | 'BELOW';
  triggered: boolean;
  acknowledged?: boolean;
  triggeredAt?: string;
  triggeredPrice?: number;
  createdAt: string;
}

interface TradeHistoryItem {
  id: string;
  time: string;
  type: string;
  symbol: string;
  qty: number;
  price: number;
  pnl: number | null;
}

interface NetWorthPoint {
  time: string;
  value: number;
}

interface Badge {
  id: string;
  title: string;
  desc: string;
  icon: string;
  unlocked: boolean;
}

interface UserData {
  uid: string;
  username: string;
  email: string;
  avatar: string;
  cash: number;
  holdings: Record<string, Holding>;
  pendingOrders: PendingOrder[];
  priceAlerts?: PriceAlert[];
  history: TradeHistoryItem[];
  netWorthHistory: NetWorthPoint[];
  badges: Badge[];
  stats: {
    wins: number;
    totalClosed: number;
    winStreak: number;
  };
}

interface LeaderboardUser {
  uid: string;
  username: string;
  avatar: string;
  netWorth: number;
  winRate: string;
  totalTrades: number;
}

const INITIAL_STOCKS: Stock[] = [
  { symbol: 'AAPL', name: 'Apple Inc.', tvSymbol: 'NASDAQ:AAPL', price: 225.40, open: 225.40, candles: [], tick: 0 },
  { symbol: 'TSLA', name: 'Tesla Inc.', tvSymbol: 'NASDAQ:TSLA', price: 248.80, open: 248.80, candles: [], tick: 0 },
  { symbol: 'RELIANCE', name: 'Reliance Ind.', tvSymbol: 'BSE:RELIANCE', price: 34.20, open: 34.20, candles: [], tick: 0 },
  { symbol: 'TCS', name: 'Tata Consultancy', tvSymbol: 'BSE:TCS', price: 48.50, open: 48.50, candles: [], tick: 0 },
  { symbol: 'SENSEX', name: 'BSE SENSEX 30', tvSymbol: 'BSE:SENSEX', price: 112.00, open: 112.00, candles: [], tick: 0 },
  { symbol: 'BTC', name: 'Bitcoin USD', tvSymbol: 'BINANCE:BTCUSDT', price: 95.00, open: 95.00, candles: [], tick: 0 }
];

const INITIAL_BADGES: Badge[] = [
  { id: 'first_profit', title: 'First Profit 🎯', desc: 'Book your first profitable trade', icon: '💰', unlocked: false },
  { id: 'streak_3', title: '3-Win Streak 🔥', desc: 'Win 3 trades in a row', icon: '🔥', unlocked: false },
  { id: 'networth_1200', title: 'Wealth Builder 🚀', desc: 'Reach $1,200+ Net Worth', icon: '🚀', unlocked: false },
  { id: 'risk_manager', title: 'Risk Manager 🛡️', desc: 'Place a trade with Stop-Loss', icon: '🛡️', unlocked: false }
];

const MARKET_NEWS_POOL = [
  { isPositive: true, template: (sym: string) => `Positive quarterly earnings report announced for ${sym}! Shares surge.` },
  { isPositive: true, template: (sym: string) => `Major institutional investors increase stake in ${sym}. Bullish momentum.` },
  { isPositive: true, template: (sym: string) => `New breakthrough product launch announced by ${sym} leadership.` },
  { isPositive: false, template: (sym: string) => `Regulatory scrutiny increases for ${sym} in global markets.` },
  { isPositive: false, template: (sym: string) => `Supply chain delays impact short-term outlook for ${sym}.` },
  { isPositive: false, template: (sym: string) => `Market correction hits sector, pulling down ${sym} temporarily.` }
];

function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIOSDevice = /iphone|ipad|ipod/.test(userAgent);
    setIsIOS(isIOSDevice);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return { isInstallable: !!deferredPrompt, isInstalled, isIOS, install };
}

function PWAInstallButton({ theme }: { theme: 'dark' | 'light' }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        onClick={install}
        className="px-3 py-1.5 bg-gradient-to-r from-blue-600 to-emerald-600 hover:from-blue-500 hover:to-emerald-500 text-white text-xs font-bold rounded-lg transition flex items-center gap-1.5 cursor-pointer shadow-lg shadow-blue-900/30"
      >
        <Zap className="w-3.5 h-3.5" /> Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className={`px-3 py-1.5 border text-xs font-semibold rounded-lg transition flex items-center gap-1.5 cursor-pointer ${
            theme === 'dark' 
              ? 'bg-[#0a1b2a] hover:bg-[#0f273d] border-emerald-500/30 text-emerald-400 hover:text-white' 
              : 'bg-slate-100 hover:bg-slate-200 border-emerald-500/40 text-emerald-700'
          }`}
        >
          Install iOS
        </button>
        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
            <div className={`w-full max-w-sm rounded-2xl p-6 shadow-2xl text-left border ${theme === 'dark' ? 'bg-[#0a1525] border-emerald-500/40 text-white' : 'bg-white border-emerald-500/30 text-slate-900'}`}>
              <h3 className="text-base font-bold mb-2">Install on iPhone / iPad</h3>
              <p className="text-xs leading-relaxed mb-4 opacity-90">
                1. Tap the <strong>Share</strong> button in Safari toolbar.<br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.
              </p>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-emerald-600 py-2 text-xs font-bold text-white hover:opacity-90 transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [firebaseUser, setFirebaseUser] = useState<any>(null);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [leaderboardUsers, setLeaderboardUsers] = useState<LeaderboardUser[]>([]);

  const [usernameInput, setUsernameInput] = useState('');
  const [activePage, setActivePage] = useState<'trade' | 'portfolio' | 'journal' | 'leaderboard' | 'badges' | 'learn'>('trade');
  const [stocks, setStocks] = useState<Stock[]>(() => {
    return INITIAL_STOCKS.map(s => {
      const candles: Candle[] = [];
      let prevClose = s.price;
      for (let i = 0; i < 36; i++) {
        const o = prevClose;
        const move = (Math.random() - 0.49) * (o * 0.015);
        const c = Math.max(1, +(o + move).toFixed(2));
        const h = +(Math.max(o, c) + Math.random() * (o * 0.006)).toFixed(2);
        const l = Math.max(0.5, +(Math.min(o, c) - Math.random() * (o * 0.006)).toFixed(2));
        candles.push({ o, h, l, c });
        prevClose = c;
      }
      return {
        ...s,
        open: candles[0].o,
        price: prevClose,
        candles
      };
    });
  });

  const [selectedSymbol, setSelectedSymbol] = useState('AAPL');
  const [orderType, setOrderType] = useState<'BUY' | 'SELL'>('BUY');
  const [executionMode, setExecutionMode] = useState<'MARKET' | 'LIMIT'>('MARKET');
  const [qtyInput, setQtyInput] = useState('1');
  const [limitPriceInput, setLimitPriceInput] = useState('');
  const [slInput, setSlInput] = useState('');
  const [tpInput, setTpInput] = useState('');
  const [chartMode, setChartMode] = useState<'candle' | 'tv'>('candle');
  const [showRsi, setShowRsi] = useState(false);
  const [toasts, setToasts] = useState<{ id: string; msg: string; color: string }[]>([]);
  const [tradeMsg, setTradeMsg] = useState<{ text: string; color: string }>({ text: '', color: '' });
  const [showAddCompanyModal, setShowAddCompanyModal] = useState(false);
  const [newSymbolInput, setNewSymbolInput] = useState('');
  const [newNameInput, setNewNameInput] = useState('');
  const [newPriceInput, setNewPriceInput] = useState('100.00');
  const [showAlertModal, setShowAlertModal] = useState(false);
  const [alertSymbol, setAlertSymbol] = useState('AAPL');
  const [alertTargetInput, setAlertTargetInput] = useState('');
  const [alertCondition, setAlertCondition] = useState<'ABOVE' | 'BELOW'>('ABOVE');
  const triggeredAlertIdsRef = useRef<Set<string>>(new Set());

  const openAlertModalForStock = (symbol: string) => {
    const st = stocks.find(s => s.symbol === symbol) || stocks[0];
    setAlertSymbol(st.symbol);
    const suggestedPrice = +(st.price * 1.02).toFixed(2);
    setAlertTargetInput(suggestedPrice.toFixed(2));
    setAlertCondition('ABOVE');
    setShowAlertModal(true);
  };

  const handleAlertTargetChange = (val: string) => {
    setAlertTargetInput(val);
    const num = parseFloat(val);
    const st = stocks.find(s => s.symbol === alertSymbol);
    if (st && !isNaN(num)) {
      setAlertCondition(num >= st.price ? 'ABOVE' : 'BELOW');
    }
  };

  const handleAddPriceAlert = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userData) return;
    const targetPrice = parseFloat(alertTargetInput);
    if (isNaN(targetPrice) || targetPrice <= 0) {
      addToast('⚠️ Kripya valid target price daalein!', '#ef4444');
      return;
    }

    const newAlert: PriceAlert = {
      id: 'alert_' + Math.random().toString(36).substring(2, 9),
      symbol: alertSymbol,
      targetPrice: +targetPrice.toFixed(2),
      condition: alertCondition,
      triggered: false,
      acknowledged: false,
      createdAt: new Date().toLocaleTimeString()
    };

    setUserData(prev => prev ? {
      ...prev,
      priceAlerts: [newAlert, ...(prev.priceAlerts || [])]
    } : prev);

    setShowAlertModal(false);
    addToast(
      `🔔 Price Alert set for <strong>${alertSymbol}</strong> (${alertCondition === 'ABOVE' ? '≥' : '≤'} $${targetPrice.toFixed(2)})`,
      '#38bdf8'
    );
  };

  const dismissAlertHighlight = (id: string) => {
    setUserData(prev => prev ? {
      ...prev,
      priceAlerts: (prev.priceAlerts || []).map(a => a.id === id ? { ...a, acknowledged: true } : a)
    } : prev);
  };

  const dismissSymbolHighlights = (symbol: string) => {
    setUserData(prev => prev ? {
      ...prev,
      priceAlerts: (prev.priceAlerts || []).map(a =>
        a.symbol === symbol && a.triggered ? { ...a, acknowledged: true } : a
      )
    } : prev);
  };

  const rearmPriceAlert = (id: string) => {
    triggeredAlertIdsRef.current.delete(id);
    setUserData(prev => prev ? {
      ...prev,
      priceAlerts: (prev.priceAlerts || []).map(a =>
        a.id === id ? { ...a, triggered: false, acknowledged: false, triggeredAt: undefined, triggeredPrice: undefined } : a
      )
    } : prev);
    addToast('🔔 Price alert re-armed and watching again.', '#38bdf8');
  };

  const deletePriceAlert = (id: string) => {
    triggeredAlertIdsRef.current.delete(id);
    setUserData(prev => prev ? {
      ...prev,
      priceAlerts: (prev.priceAlerts || []).filter(a => a.id !== id)
    } : prev);
    addToast('🗑️ Price alert removed.', '#94a3b8');
  };

  const handleAddCompany = (e: React.FormEvent) => {
    e.preventDefault();
    const sym = newSymbolInput.trim().toUpperCase();
    const name = newNameInput.trim();
    const price = parseFloat(newPriceInput);

    if (!sym || !name || isNaN(price) || price <= 0) {
      alert('Kripya valid symbol, name aur price daalein!');
      return;
    }

    if (stocks.some(s => s.symbol === sym)) {
      alert('Yeh company symbol pehle se added hai!');
      return;
    }

    const candles: Candle[] = [];
    let prevClose = price;
    for (let i = 0; i < 36; i++) {
      const o = prevClose;
      const move = (Math.random() - 0.49) * (o * 0.015);
      const c = Math.max(1, +(o + move).toFixed(2));
      const h = +(Math.max(o, c) + Math.random() * (o * 0.006)).toFixed(2);
      const l = Math.max(0.5, +(Math.min(o, c) - Math.random() * (o * 0.006)).toFixed(2));
      candles.push({ o, h, l, c });
      prevClose = c;
    }

    const newStock: Stock = {
      symbol: sym,
      name,
      tvSymbol: `NASDAQ:${sym}`,
      price: prevClose,
      open: candles[0].o,
      candles,
      tick: 0
    };

    setStocks(prev => [...prev, newStock]);
    setSelectedSymbol(sym);
    setLimitPriceInput(prevClose.toFixed(2));
    setShowAddCompanyModal(false);
    setNewSymbolInput('');
    setNewNameInput('');
    setNewPriceInput('100.00');
    addToast(`🏢 Company ${sym} (${name}) successfully added!`, '#10b981');
  };

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rsiCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const netWorthCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const allocationCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const tvContainerRef = useRef<HTMLDivElement | null>(null);
  const loadedTvSymbolRef = useRef<string>('');

  // Test Firestore Connection on startup
  useEffect(() => {
    getDocFromServer(doc(db, 'test', 'connection')).catch(() => {});
  }, []);

  // Firebase Auth State Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setFirebaseUser(user);
        const userRef = doc(db, 'users', user.uid);
        try {
          const snap = await getDoc(userRef);
          const timeStr = new Date().toLocaleTimeString();

          if (snap.exists()) {
            const data = snap.data() as UserData;
            setUserData({
              uid: user.uid,
              username: data.username || user.displayName || 'Trader',
              email: data.email || user.email || 'trader@gmail.com',
              avatar: data.avatar || user.photoURL || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop',
              cash: data.cash ?? 1000,
              holdings: data.holdings || {},
              pendingOrders: data.pendingOrders || [],
              priceAlerts: data.priceAlerts || [],
              history: data.history || [],
              netWorthHistory: data.netWorthHistory || [{ time: timeStr, value: data.cash ?? 1000 }],
              badges: data.badges || INITIAL_BADGES,
              stats: data.stats || { wins: 0, totalClosed: 0, winStreak: 0 }
            });
          } else {
            const newUser: UserData = {
              uid: user.uid,
              username: user.displayName || 'Trader',
              email: user.email || 'trader@gmail.com',
              avatar: user.photoURL || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop',
              cash: 1000.00,
              holdings: {},
              pendingOrders: [],
              priceAlerts: [],
              history: [],
              netWorthHistory: [{ time: timeStr, value: 1000.00 }],
              badges: INITIAL_BADGES,
              stats: { wins: 0, totalClosed: 0, winStreak: 0 }
            };
            await setDoc(userRef, newUser);
            setUserData(newUser);
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
        }
      } else {
        setFirebaseUser(null);
        setUserData(null);
      }
    });
    return () => unsubscribe();
  }, []);

  // Real-time Leaderboard subscription
  useEffect(() => {
    const q = query(collection(db, 'users'), orderBy('netWorth', 'desc'), limit(20));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list: LeaderboardUser[] = [];
      snapshot.forEach(docSnap => {
        const d = docSnap.data();
        let invested = 0;
        if (d.holdings) {
          for (const [sym, h] of Object.entries(d.holdings)) {
            const st = stocks.find(s => s.symbol === sym);
            if (st && typeof h === 'object' && h !== null && 'qty' in h) {
              invested += (h as { qty: number }).qty * st.price;
            }
          }
        }
        const nw = (d.cash || 1000) + invested;
        const totalClosed = d.stats?.totalClosed || 0;
        const wins = d.stats?.wins || 0;
        const wRate = totalClosed > 0 ? ((wins / totalClosed) * 100).toFixed(0) + '%' : '0%';

        list.push({
          uid: d.uid || docSnap.id,
          username: d.username || 'Trader',
          avatar: d.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop',
          netWorth: +nw.toFixed(2),
          winRate: wRate,
          totalTrades: totalClosed
        });
      });
      setLeaderboardUsers(list);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'users');
    });

    return () => unsubscribe();
  }, [stocks]);

  // Save to Firestore on userData change
  useEffect(() => {
    if (!userData || !firebaseUser) return;
    let investedVal = 0;
    for (const [sym, h] of Object.entries(userData.holdings || {})) {
      const st = stocks.find(s => s.symbol === sym);
      if (st) investedVal += h.qty * st.price;
    }
    const nw = +(userData.cash + investedVal).toFixed(2);
    const totalC = userData.stats?.totalClosed || 0;
    const winsCount = userData.stats?.wins || 0;
    const wRate = totalC > 0 ? ((winsCount / totalC) * 100).toFixed(0) + '%' : '0%';

    const userRef = doc(db, 'users', firebaseUser.uid);
    setDoc(userRef, {
      ...userData,
      netWorth: nw,
      winRate: wRate,
      updatedAt: new Date().toISOString()
    }, { merge: true }).then(() => {
      setCloudSynced(true);
      setTimeout(() => setCloudSynced(false), 2000);
    }).catch(err => {
      handleFirestoreError(err, OperationType.WRITE, `users/${firebaseUser.uid}`);
    });
  }, [userData, firebaseUser, stocks]);

  const addToast = (msg: string, color = '#10b981') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts(prev => [...prev, { id, msg, color }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4500);
  };

  const checkAndUnlockBadge = (badgeId: string, currentData: UserData): UserData => {
    const badgesList = currentData.badges || INITIAL_BADGES;
    const badgeIndex = badgesList.findIndex(b => b.id === badgeId);
    if (badgeIndex !== -1 && !badgesList[badgeIndex].unlocked) {
      const updatedBadges = [...badgesList];
      updatedBadges[badgeIndex] = { ...updatedBadges[badgeIndex], unlocked: true };
      addToast(`🏆 <strong>Badge Unlocked!</strong> ${updatedBadges[badgeIndex].title} - ${updatedBadges[badgeIndex].desc}`, '#10b981');
      return { ...currentData, badges: updatedBadges };
    }
    return currentData;
  };

  const loginWithGoogle = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      addToast('🔐 Successfully signed in with Google!', '#10b981');
    } catch (err: any) {
      console.error("Google auth popup error:", err);
      const timeStr = new Date().toLocaleTimeString();
      const mockUser: UserData = {
        uid: 'guest_' + Math.random().toString(36).substring(2, 9),
        username: 'Piyush Kumar',
        email: 'kumarpiyu342@gmail.com',
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop',
        cash: 1000.00,
        holdings: {},
        pendingOrders: [],
        priceAlerts: [],
        history: [],
        netWorthHistory: [{ time: timeStr, value: 1000.00 }],
        badges: INITIAL_BADGES,
        stats: { wins: 0, totalClosed: 0, winStreak: 0 }
      };
      setUserData(mockUser);
      addToast('🔐 Signed in successfully!', '#10b981');
    }
  };

  const loginCustomUser = (e: React.FormEvent) => {
    e.preventDefault();
    const name = usernameInput.trim();
    if (!name) {
      alert('Kripya apna naam daalein!');
      return;
    }
    const timeStr = new Date().toLocaleTimeString();
    const newUser: UserData = {
      uid: 'user_' + Math.random().toString(36).substring(2, 9),
      username: name,
      email: `${name.toLowerCase().replace(/\s+/g, '')}@gmail.com`,
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop',
      cash: 1000.00,
      holdings: {},
      pendingOrders: [],
      priceAlerts: [],
      history: [],
      netWorthHistory: [{ time: timeStr, value: 1000.00 }],
      badges: INITIAL_BADGES,
      stats: { wins: 0, totalClosed: 0, winStreak: 0 }
    };
    setUserData(newUser);
    addToast(`🎉 Welcome ${name}! Aapko $1,000 virtual cash mila hai.`, '#10b981');
  };

  const logoutUser = async () => {
    try {
      await signOut(auth);
    } catch {}
    setUserData(null);
    setFirebaseUser(null);
  };

  const resetAccount = () => {
    if (window.confirm('Account ko fir se $1,000 par reset karein?')) {
      if (!userData) return;
      triggeredAlertIdsRef.current.clear();
      const timeStr = new Date().toLocaleTimeString();
      setUserData({
        ...userData,
        cash: 1000.00,
        holdings: {},
        pendingOrders: [],
        priceAlerts: [],
        history: [],
        netWorthHistory: [{ time: timeStr, value: 1000.00 }],
        badges: INITIAL_BADGES,
        stats: { wins: 0, totalClosed: 0, winStreak: 0 }
      });
      addToast('🔄 Account $1,000 par reset ho gaya!', '#3b82f6');
    }
  };

  // Market News Generator
  useEffect(() => {
    if (!userData) return;

    const newsInterval = setInterval(() => {
      const randomStock = stocks[Math.floor(Math.random() * stocks.length)];
      const randomNewsItem = MARKET_NEWS_POOL[Math.floor(Math.random() * MARKET_NEWS_POOL.length)];
      const headline = randomNewsItem.template(randomStock.symbol);
      const spikeFactor = randomNewsItem.isPositive ? 1.025 : 0.975;

      setStocks(prev => prev.map(s => {
        if (s.symbol === randomStock.symbol) {
          const influencedPrice = +(s.price * spikeFactor).toFixed(2);
          const lastC = s.candles[s.candles.length - 1];
          const updatedCandles = [...s.candles];
          updatedCandles[updatedCandles.length - 1] = {
            ...lastC,
            c: influencedPrice,
            h: Math.max(lastC.h, influencedPrice),
            l: Math.min(lastC.l, influencedPrice)
          };
          return {
            ...s,
            price: influencedPrice,
            candles: updatedCandles
          };
        }
        return s;
      }));

      const toastColor = randomNewsItem.isPositive ? '#10b981' : '#ef4444';
      addToast(`📰 <strong>Market News (${randomStock.symbol}):</strong> ${headline}`, toastColor);
    }, 30000);

    return () => clearInterval(newsInterval);
  }, [userData, stocks]);

  // Live Price Tick & Auto SL/Target & Limit Orders Engine
  useEffect(() => {
    if (!userData) return;

    const interval = setInterval(() => {
      setStocks(prevStocks => {
        let updatedHoldings = { ...(userData.holdings || {}) };
        let updatedPending = [...(userData.pendingOrders || [])];
        let updatedCash = userData.cash ?? 1000;
        let newHistory = [...(userData.history || [])];
        let statsWins = userData.stats?.wins ?? 0;
        let statsTotal = userData.stats?.totalClosed ?? 0;
        let statsStreak = userData.stats?.winStreak ?? 0;
        let currentUserData = userData;

        const nextStocks = prevStocks.map(s => {
          const move = (Math.random() - 0.495) * (s.price * 0.008);
          const newPrice = Math.max(1, +(s.price + move).toFixed(2));
          const newTick = s.tick + 1;

          let candles = [...s.candles];
          const lastCandle = candles[candles.length - 1];
          if (newTick % 4 === 0) {
            candles.push({
              o: lastCandle.c,
              h: Math.max(lastCandle.c, newPrice),
              l: Math.min(lastCandle.c, newPrice),
              c: newPrice
            });
            if (candles.length > 50) candles.shift();
          } else {
            candles[candles.length - 1] = {
              ...lastCandle,
              c: newPrice,
              h: Math.max(lastCandle.h, newPrice),
              l: Math.min(lastCandle.l, newPrice)
            };
          }

          // Check Limit Orders
          updatedPending = updatedPending.filter(po => {
            if (po.symbol === s.symbol) {
              const triggered = po.type === 'BUY' ? newPrice <= po.limitPrice : newPrice >= po.limitPrice;
              if (triggered) {
                const totalCost = +(po.qty * newPrice).toFixed(2);
                if (po.type === 'BUY' && updatedCash >= totalCost) {
                  updatedCash = +(updatedCash - totalCost).toFixed(2);
                  const existing = updatedHoldings[s.symbol] || { qty: 0, avgPrice: 0, sl: null, tp: null };
                  const newQty = +(existing.qty + po.qty).toFixed(4);
                  const newAvg = +(((existing.qty * existing.avgPrice) + totalCost) / newQty).toFixed(2);
                  updatedHoldings[s.symbol] = {
                    qty: newQty,
                    avgPrice: newAvg,
                    sl: po.sl !== null ? po.sl : existing.sl,
                    tp: po.tp !== null ? po.tp : existing.tp
                  };

                  const timeStr = new Date().toLocaleTimeString();
                  newHistory.unshift({
                    id: Math.random().toString(36),
                    time: timeStr,
                    type: 'LIMIT BUY EXECUTED',
                    symbol: s.symbol,
                    qty: po.qty,
                    price: newPrice,
                    pnl: null
                  });
                  addToast(`⚡ Limit Order Triggered! Bought ${po.qty} ${s.symbol} @ $${newPrice}`, '#3b82f6');
                  return false;
                }
              }
            }
            return true;
          });

          // Check SL / TP
          const h = updatedHoldings[s.symbol];
          if (h && h.qty > 0) {
            const timeStr = new Date().toLocaleTimeString();
            if (h.tp && newPrice >= h.tp) {
              const proceeds = +(h.qty * newPrice).toFixed(2);
              const pnl = +((newPrice - h.avgPrice) * h.qty).toFixed(2);
              updatedCash = +(updatedCash + proceeds).toFixed(2);
              statsTotal += 1;
              if (pnl > 0) {
                statsWins += 1;
                statsStreak += 1;
              } else {
                statsStreak = 0;
              }
              
              newHistory.unshift({
                id: Math.random().toString(36),
                time: timeStr,
                type: 'TARGET HIT 🎯',
                symbol: s.symbol,
                qty: h.qty,
                price: newPrice,
                pnl
              });

              delete updatedHoldings[s.symbol];
              addToast(`🎯 TARGET HIT! Sold ${s.symbol} (+${pnl >= 0 ? '$' + pnl.toFixed(2) : '-$' + Math.abs(pnl).toFixed(2)})`, '#10b981');
            } else if (h.sl && newPrice <= h.sl) {
              const proceeds = +(h.qty * newPrice).toFixed(2);
              const pnl = +((newPrice - h.avgPrice) * h.qty).toFixed(2);
              updatedCash = +(updatedCash + proceeds).toFixed(2);
              statsTotal += 1;
              if (pnl > 0) {
                statsWins += 1;
                statsStreak += 1;
              } else {
                statsStreak = 0;
              }

              newHistory.unshift({
                id: Math.random().toString(36),
                time: timeStr,
                type: 'STOP-LOSS 🛡️',
                symbol: s.symbol,
                qty: h.qty,
                price: newPrice,
                pnl
              });

              delete updatedHoldings[s.symbol];
              addToast(`🛡️ STOP-LOSS HIT! Sold ${s.symbol} (${pnl >= 0 ? '+$' + pnl.toFixed(2) : '-$' + Math.abs(pnl).toFixed(2)})`, '#ef4444');
            }
          }

          return {
            ...s,
            price: newPrice,
            tick: newTick,
            candles
          };
        });

        let currentInvested = 0;
        for (const [sym, h] of Object.entries(updatedHoldings)) {
          const st = nextStocks.find(s => s.symbol === sym);
          if (st) currentInvested += h.qty * st.price;
        }
        const currentNetWorth = +(updatedCash + currentInvested).toFixed(2);
        const timeStr = new Date().toLocaleTimeString();

        let newNetWorthHistory = [...(userData.netWorthHistory || [])];
        if (newNetWorthHistory.length === 0 || Math.abs(newNetWorthHistory[newNetWorthHistory.length - 1].value - currentNetWorth) > 0.01) {
          newNetWorthHistory.push({ time: timeStr, value: currentNetWorth });
          if (newNetWorthHistory.length > 25) newNetWorthHistory.shift();
        }

        currentUserData = {
          ...userData,
          cash: updatedCash,
          holdings: updatedHoldings,
          pendingOrders: updatedPending,
          history: newHistory,
          netWorthHistory: newNetWorthHistory,
          badges: userData.badges || INITIAL_BADGES,
          stats: { wins: statsWins, totalClosed: statsTotal, winStreak: statsStreak }
        };

        if (newHistory.some(t => t.pnl !== null && t.pnl > 0)) {
          currentUserData = checkAndUnlockBadge('first_profit', currentUserData);
        }
        if (statsStreak >= 3) {
          currentUserData = checkAndUnlockBadge('streak_3', currentUserData);
        }
        if (currentNetWorth >= 1200) {
          currentUserData = checkAndUnlockBadge('networth_1200', currentUserData);
        }

        setUserData(currentUserData);
        return nextStocks;
      });
    }, 1500);

    return () => clearInterval(interval);
  }, [userData]);

  // Price Alerts Monitoring Engine
  useEffect(() => {
    if (!userData?.priceAlerts || userData.priceAlerts.length === 0) return;

    let hasChanges = false;
    const nowTime = new Date().toLocaleTimeString();

    const updatedAlerts = userData.priceAlerts.map(alert => {
      if (alert.triggered) return alert;
      const stock = stocks.find(s => s.symbol === alert.symbol);
      if (!stock) return alert;

      const hit = alert.condition === 'ABOVE'
        ? stock.price >= alert.targetPrice
        : stock.price <= alert.targetPrice;

      if (hit) {
        hasChanges = true;
        if (!triggeredAlertIdsRef.current.has(alert.id)) {
          triggeredAlertIdsRef.current.add(alert.id);
          addToast(
            `🔔 <strong>Price Alert Hit!</strong> ${stock.symbol} reached <strong>$${stock.price.toFixed(2)}</strong> (${alert.condition === 'ABOVE' ? '≥' : '≤'} $${alert.targetPrice.toFixed(2)})`,
            '#f59e0b'
          );
        }
        return {
          ...alert,
          triggered: true,
          acknowledged: false,
          triggeredAt: nowTime,
          triggeredPrice: stock.price
        };
      }
      return alert;
    });

    if (hasChanges) {
      setUserData(prev => prev ? { ...prev, priceAlerts: updatedAlerts } : prev);
    }
  }, [stocks, userData]);

  const activeStock = stocks.find(s => s.symbol === selectedSymbol) || stocks[0];
  const activeHolding = userData?.holdings?.[selectedSymbol] || null;
  const userPriceAlerts = userData?.priceAlerts;

  // Candlestick Chart effect
  useEffect(() => {
    if (activePage !== 'trade' || chartMode !== 'candle') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = canvas.clientWidth || 650;
    canvas.height = showRsi ? 240 : 320;

    const candles = activeStock.candles;
    const stockAlerts = (userPriceAlerts || []).filter(a => a.symbol === activeStock.symbol && !a.triggered);
    let allVals = candles.flatMap(c => [c.h, c.l]);
    if (activeHolding?.sl) allVals.push(activeHolding.sl);
    if (activeHolding?.tp) allVals.push(activeHolding.tp);
    if (activeHolding?.avgPrice) allVals.push(activeHolding.avgPrice);
    stockAlerts.forEach(a => allVals.push(a.targetPrice));

    const min = Math.min(...allVals) * 0.995;
    const max = Math.max(...allVals) * 1.005;
    const range = max - min || 1;
    const padTop = 20, padBot = 20, padRight = 60;
    const chartH = canvas.height - padTop - padBot;
    const chartW = canvas.width - padRight;

    const getY = (val: number) => padTop + chartH - ((val - min) / range) * chartH;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = theme === 'dark' ? '#0d233a' : '#cbd5e1';
    ctx.fillStyle = theme === 'dark' ? '#64748b' : '#64748b';
    ctx.font = '11px sans-serif';
    for (let i = 0; i <= 4; i++) {
      const val = min + (range * i) / 4;
      const y = getY(val);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(chartW, y);
      ctx.stroke();
      ctx.fillText('$' + val.toFixed(2), chartW + 6, y + 4);
    }

    const step = chartW / candles.length;
    const candleW = Math.max(3, step * 0.65);

    candles.forEach((c, idx) => {
      const x = idx * step + step / 2;
      const isBull = c.c >= c.o;
      ctx.strokeStyle = isBull ? '#10b981' : '#ef4444';
      ctx.fillStyle = isBull ? '#10b981' : '#ef4444';

      ctx.beginPath();
      ctx.moveTo(x, getY(c.h));
      ctx.lineTo(x, getY(c.l));
      ctx.lineWidth = 1.4;
      ctx.stroke();

      const yOpen = getY(c.o);
      const yClose = getY(c.c);
      const bodyH = Math.max(2, Math.abs(yClose - yOpen));
      ctx.fillRect(x - candleW / 2, Math.min(yOpen, yClose), candleW, bodyH);
    });

    if (candles.length > 9) {
      const k = 2 / (9 + 1);
      let ema = candles[0].c;
      ctx.beginPath();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.8;
      candles.forEach((c, idx) => {
        ema = c.c * k + ema * (1 - k);
        const x = idx * step + step / 2;
        const y = getY(ema);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    const drawHLine = (price: number, color: string, label: string) => {
      const y = getY(price);
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(chartW, y);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText(`${label}: $${price.toFixed(2)}`, 8, y - 5);
      ctx.restore();
    };

    if (activeHolding) {
      drawHLine(activeHolding.avgPrice, '#38bdf8', 'BUY');
      if (activeHolding.tp) drawHLine(activeHolding.tp, '#10b981', 'TARGET');
      if (activeHolding.sl) drawHLine(activeHolding.sl, '#ef4444', 'SL');
    }
    stockAlerts.forEach(a => {
      drawHLine(a.targetPrice, '#f59e0b', `ALERT ${a.condition === 'ABOVE' ? '≥' : '≤'}`);
    });
  }, [activeStock, chartMode, activeHolding, userPriceAlerts, showRsi, activePage, theme]);

  // RSI Subchart effect
  useEffect(() => {
    if (activePage !== 'trade' || !showRsi || chartMode !== 'candle') return;
    const canvas = rsiCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = canvas.clientWidth || 650;
    canvas.height = 110;

    const candles = activeStock.candles;
    const padTop = 15, padBot = 15, padRight = 60;
    const chartH = canvas.height - padTop - padBot;
    const chartW = canvas.width - padRight;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const rsiValues: number[] = [];
    let gains = 0, losses = 0;
    for (let i = 1; i < candles.length; i++) {
      const diff = candles[i].c - candles[i - 1].c;
      if (i <= 14) {
        if (diff >= 0) gains += diff; else losses -= diff;
        if (i === 14) {
          const avgGain = gains / 14;
          const avgLoss = losses / 14;
          const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
          rsiValues.push(100 - (100 / (1 + rs)));
        } else {
          rsiValues.push(50);
        }
      } else {
        const diff = candles[i].c - candles[i - 1].c;
        const avgGain = (gains * 13 + (diff > 0 ? diff : 0)) / 14;
        const avgLoss = (losses * 13 + (diff < 0 ? -diff : 0)) / 14;
        gains = avgGain;
        losses = avgLoss;
        const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
        rsiValues.push(100 - (100 / (1 + rs)));
      }
    }

    const getRsiY = (val: number) => padTop + chartH - (val / 100) * chartH;

    [70, 30].forEach(level => {
      const y = getRsiY(level);
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = level === 70 ? '#ef4444' : '#10b981';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(chartW, y);
      ctx.stroke();
      ctx.fillStyle = level === 70 ? '#ef4444' : '#10b981';
      ctx.font = '10px sans-serif';
      ctx.fillText(`RSI ${level}`, chartW + 6, y + 4);
      ctx.restore();
    });

    if (rsiValues.length > 1) {
      const step = chartW / rsiValues.length;
      ctx.beginPath();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.8;
      rsiValues.forEach((val, idx) => {
        const x = idx * step + step / 2;
        const y = getRsiY(val);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
  }, [activeStock, showRsi, chartMode, activePage]);

  // Net Worth Chart effect
  useEffect(() => {
    const canvas = netWorthCanvasRef.current;
    if (!canvas || !userData) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = canvas.clientWidth || 360;
    canvas.height = 180;

    const points = userData.netWorthHistory && userData.netWorthHistory.length > 0 
      ? userData.netWorthHistory 
      : [{ time: 'Start', value: 1000 }];

    const values = points.map(p => p.value);
    const minVal = Math.min(...values) * 0.995;
    const maxVal = Math.max(...values) * 1.005;
    const range = maxVal - minVal || 1;
    const padTop = 16, padBot = 20, padLeft = 10, padRight = 10;
    const chartH = canvas.height - padTop - padBot;
    const chartW = canvas.width - padLeft - padRight;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = theme === 'dark' ? '#0d233a' : '#cbd5e1';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 3; i++) {
      const val = minVal + (range * i) / 3;
      const y = padTop + chartH - ((val - minVal) / range) * chartH;
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(padLeft + chartW, y);
      ctx.stroke();
    }

    if (points.length < 2) {
      ctx.fillStyle = '#64748b';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Collecting net worth progression data...', canvas.width / 2, canvas.height / 2);
      return;
    }

    const step = chartW / (points.length - 1);
    const gradient = ctx.createLinearGradient(0, padTop, 0, padTop + chartH);
    gradient.addColorStop(0, 'rgba(16, 185, 129, 0.4)');
    gradient.addColorStop(1, 'rgba(14, 165, 233, 0.0)');

    ctx.beginPath();
    points.forEach((p, idx) => {
      const x = padLeft + idx * step;
      const y = padTop + chartH - ((p.value - minVal) / range) * chartH;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.lineTo(padLeft + chartW, padTop + chartH);
    ctx.lineTo(padLeft, padTop + chartH);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();

    ctx.beginPath();
    points.forEach((p, idx) => {
      const x = padLeft + idx * step;
      const y = padTop + chartH - ((p.value - minVal) / range) * chartH;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    points.forEach((p, idx) => {
      const x = padLeft + idx * step;
      const y = padTop + chartH - ((p.value - minVal) / range) * chartH;
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
    });
  }, [userData, activePage, theme]);

  // Allocation Chart effect
  useEffect(() => {
    const canvas = allocationCanvasRef.current;
    if (!canvas || !userData) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = canvas.clientWidth || 240;
    canvas.height = 180;

    let investedTotal = 0;
    const slices: { label: string; value: number; color: string }[] = [];
    const colors = ['#38bdf8', '#10b981', '#34d399', '#60a5fa', '#059669', '#0284c7'];

    slices.push({ label: 'Cash', value: userData.cash || 1000, color: theme === 'dark' ? '#0b1d2e' : '#e2e8f0' });

    let colorIdx = 0;
    const holdingsObj = userData.holdings || {};
    for (const [sym, h] of Object.entries(holdingsObj)) {
      const st = stocks.find(s => s.symbol === sym);
      if (st) {
        const val = h.qty * st.price;
        investedTotal += val;
        slices.push({ label: sym, value: val, color: colors[colorIdx % colors.length] });
        colorIdx++;
      }
    }

    const totalWorth = (userData.cash || 1000) + investedTotal;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;
    const radius = Math.min(centerX, centerY) - 20;
    const innerRadius = radius * 0.55;

    let startAngle = 0;
    slices.forEach(slice => {
      const sliceAngle = totalWorth > 0 ? (slice.value / totalWorth) * (Math.PI * 2) : 0;
      if (sliceAngle <= 0) return;

      ctx.beginPath();
      ctx.arc(centerX, centerY, radius, startAngle, startAngle + sliceAngle);
      ctx.arc(centerX, centerY, innerRadius, startAngle + sliceAngle, startAngle, true);
      ctx.closePath();
      ctx.fillStyle = slice.color;
      ctx.fill();

      startAngle += sliceAngle;
    });

    ctx.fillStyle = theme === 'dark' ? '#f1f5f9' : '#0f172a';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Allocation', centerX, centerY - 6);
    ctx.fillStyle = '#10b981';
    ctx.font = '11px sans-serif';
    ctx.fillText(`$${totalWorth.toFixed(0)}`, centerX, centerY + 12);
  }, [userData, stocks, activePage, theme]);

  // TradingView widget effect
  useEffect(() => {
    if (activePage !== 'trade' || chartMode !== 'tv') return;
    const container = tvContainerRef.current;
    if (!container) return;

    if (loadedTvSymbolRef.current === activeStock.tvSymbol && container.innerHTML.trim() !== '') return;
    loadedTvSymbolRef.current = activeStock.tvSymbol;

    container.innerHTML = '';
    const wrapper = document.createElement('div');
    wrapper.className = 'tradingview-widget-container';
    wrapper.style.height = '100%';
    wrapper.style.width = '100%';

    const widgetDiv = document.createElement('div');
    widgetDiv.className = 'tradingview-widget-container__widget';
    widgetDiv.style.height = '100%';
    widgetDiv.style.width = '100%';

    const script = document.createElement('script');
    script.type = 'text/javascript';
    script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
    script.async = true;
    script.innerHTML = JSON.stringify({
      autosize: true,
      symbol: activeStock.tvSymbol,
      interval: "15",
      timezone: "Asia/Kolkata",
      theme: theme === 'dark' ? 'dark' : 'light',
      style: "1",
      locale: "en",
      allow_symbol_change: true,
      calendar: false,
      support_host: "https://www.tradingview.com"
    });

    wrapper.appendChild(widgetDiv);
    wrapper.appendChild(script);
    container.appendChild(wrapper);
  }, [chartMode, activeStock, activePage, theme]);

  const executeOrder = () => {
    if (!userData) return;
    const qty = parseFloat(qtyInput);
    if (!qty || qty <= 0) {
      setTradeMsg({ text: 'Kripya valid quantity daalein!', color: '#ef4444' });
      return;
    }

    const timeStr = new Date().toLocaleTimeString();
    const sl = slInput ? parseFloat(slInput) : null;
    const tp = tpInput ? parseFloat(tpInput) : null;

    let updatedUserData = { ...userData };

    if (sl !== null) {
      updatedUserData = checkAndUnlockBadge('risk_manager', updatedUserData);
    }

    if (executionMode === 'MARKET') {
      const totalCost = +(qty * activeStock.price).toFixed(2);
      if (orderType === 'BUY') {
        if (sl && sl >= activeStock.price) {
          setTradeMsg({ text: 'Stop-Loss current price se kam hona chahiye!', color: '#ef4444' });
          return;
        }
        if (tp && tp <= activeStock.price) {
          setTradeMsg({ text: 'Target current price se zyada hona chahiye!', color: '#ef4444' });
          return;
        }
        if (totalCost > updatedUserData.cash) {
          setTradeMsg({ text: 'Insufficient virtual cash balance!', color: '#ef4444' });
          return;
        }

        const newCash = +(updatedUserData.cash - totalCost).toFixed(2);
        const holdings = { ...(updatedUserData.holdings || {}) };
        const existing = holdings[activeStock.symbol] || { qty: 0, avgPrice: 0, sl: null, tp: null };
        const newQty = +(existing.qty + qty).toFixed(4);
        const newAvg = +(((existing.qty * existing.avgPrice) + totalCost) / newQty).toFixed(2);

        holdings[activeStock.symbol] = {
          qty: newQty,
          avgPrice: newAvg,
          sl: sl !== null ? sl : existing.sl,
          tp: tp !== null ? tp : existing.tp
        };

        const newHistory = [
          {
            id: Math.random().toString(36),
            time: timeStr,
            type: 'BUY',
            symbol: activeStock.symbol,
            qty,
            price: activeStock.price,
            pnl: null
          },
          ...(updatedUserData.history || [])
        ];

        setUserData({
          ...updatedUserData,
          cash: newCash,
          holdings,
          history: newHistory
        });

        setTradeMsg({ text: `✅ Bought ${qty} ${activeStock.symbol} @ $${activeStock.price.toFixed(2)}`, color: '#10b981' });
        addToast(`🟢 Bought ${qty} ${activeStock.symbol} @ $${activeStock.price.toFixed(2)}`, '#10b981');
      } else {
        const existing = updatedUserData.holdings?.[activeStock.symbol];
        if (!existing || existing.qty < qty) {
          setTradeMsg({ text: 'Aapke paas itne shares sell karne ke liye nahi hain!', color: '#ef4444' });
          return;
        }
        closePosition(activeStock.symbol, qty, 'MANUAL SELL');
      }
    } else {
      const limitPrice = parseFloat(limitPriceInput);
      if (!limitPrice || limitPrice <= 0) {
        setTradeMsg({ text: 'Valid limit price daalein!', color: '#ef4444' });
        return;
      }

      const totalCost = +(qty * limitPrice).toFixed(2);
      if (orderType === 'BUY' && totalCost > updatedUserData.cash) {
        setTradeMsg({ text: 'Insufficient cash for limit order!', color: '#ef4444' });
        return;
      }

      const newPending: PendingOrder = {
        id: Math.random().toString(36),
        symbol: activeStock.symbol,
        type: orderType,
        qty,
        limitPrice,
        sl,
        tp,
        time: timeStr
      };

      setUserData({
        ...updatedUserData,
        pendingOrders: [newPending, ...(updatedUserData.pendingOrders || [])]
      });

      setTradeMsg({ text: `⏳ Limit Order placed @ $${limitPrice}`, color: '#38bdf8' });
      addToast(`⏳ Limit Order placed for ${qty} ${activeStock.symbol} @ $${limitPrice}`, '#38bdf8');
    }
  };

  const cancelPendingOrder = (id: string) => {
    if (!userData) return;
    setUserData({
      ...userData,
      pendingOrders: (userData.pendingOrders || []).filter(o => o.id !== id)
    });
    addToast('🗑️ Limit order cancelled.', '#94a3b8');
  };

  const closePosition = (symbol: string, qtyToSell: number, reason: string) => {
    if (!userData) return;
    const stock = stocks.find(s => s.symbol === symbol) || activeStock;
    const existing = userData.holdings?.[symbol];
    if (!existing) return;

    const proceeds = +(qtyToSell * stock.price).toFixed(2);
    const pnl = +((stock.price - existing.avgPrice) * qtyToSell).toFixed(2);

    const newCash = +(userData.cash + proceeds).toFixed(2);
    const holdings = { ...(userData.holdings || {}) };
    
    const remainingQty = +(existing.qty - qtyToSell).toFixed(4);
    if (remainingQty <= 0.0001) {
      delete holdings[symbol];
    } else {
      holdings[symbol] = { ...existing, qty: remainingQty };
    }

    const stats = { ...(userData.stats || { wins: 0, totalClosed: 0, winStreak: 0 }) };
    stats.totalClosed += 1;
    if (pnl > 0) {
      stats.wins += 1;
      stats.winStreak += 1;
    } else {
      stats.winStreak = 0;
    }

    const timeStr = new Date().toLocaleTimeString();
    const newHistory = [
      {
        id: Math.random().toString(36),
        time: timeStr,
        type: reason,
        symbol,
        qty: qtyToSell,
        price: stock.price,
        pnl
      },
      ...(userData.history || [])
    ];

    let updatedUserData: UserData = {
      ...userData,
      cash: newCash,
      holdings,
      history: newHistory,
      stats
    };

    if (pnl > 0) {
      updatedUserData = checkAndUnlockBadge('first_profit', updatedUserData);
    }
    if (stats.winStreak >= 3) {
      updatedUserData = checkAndUnlockBadge('streak_3', updatedUserData);
    }

    setUserData(updatedUserData);

    const pnlTxt = `${pnl >= 0 ? '+' : ''}$${pnl.toFixed(2)}`;
    setTradeMsg({ text: `✅ Sold ${qtyToSell} ${symbol} (${pnlTxt})`, color: pnl >= 0 ? '#10b981' : '#ef4444' });
    addToast(`✅ Sold ${qtyToSell} ${symbol} (${pnlTxt})`, pnl >= 0 ? '#10b981' : '#ef4444');
  };

  const bgApp = theme === 'dark' ? 'bg-[#050b14] text-[#f1f5f9]' : 'bg-[#f8fafc] text-[#0f172a]';
  const cardBg = theme === 'dark' ? 'bg-[#0b1728] border-emerald-500/20' : 'bg-white border-emerald-500/30 shadow-sm';
  const innerBg = theme === 'dark' ? 'bg-[#050b14] border-emerald-500/20' : 'bg-slate-50 border-emerald-500/20';

  // If not logged in
  if (!userData) {
    return (
      <div className={`min-h-screen ${bgApp} flex items-center justify-center p-4 transition-colors`}>
        <div className={`border rounded-2xl p-8 max-w-[430px] w-full text-center shadow-2xl ${theme === 'dark' ? 'bg-[#0b1728] border-emerald-500/30 shadow-emerald-950/40' : 'bg-white border-emerald-500/30 shadow-slate-200'}`}>
          <div className="flex justify-end mb-2">
            <button
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="p-2 rounded-xl border border-emerald-500/30 hover:opacity-80 transition cursor-pointer flex items-center gap-1 text-xs font-semibold"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-sky-600" />}
              {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
            </button>
          </div>
          <div className="flex justify-center mb-3">
            <img src="/assets/aistudio/image_46934788.png" alt="Trade Fast Logo" className="w-20 h-20 rounded-2xl shadow-xl border-2 border-emerald-500 object-cover" />
          </div>
          <div className="text-3xl font-extrabold text-[#38bdf8] mb-1">
            Trade <span className="text-[#10b981]">Fast</span>
          </div>
          <div className="inline-block bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs px-3 py-1 rounded-full font-semibold mb-4 border border-emerald-500/20">
            Theme Toggle & Cloud Sync • Paper Trading
          </div>
          <p className={`text-sm leading-relaxed mb-6 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>
            Sign in with your Google account to receive <strong>$1,000 Virtual Money</strong>, sync progress, and compete on the Global Leaderboard!
            <br /><br />
            <span className="text-xs text-amber-500 dark:text-amber-400">⚠️ Note: Yeh paisa sirf seekhne ke liye app me rahega — isse kahin transfer/withdraw nahi kiya ja sakta.</span>
          </p>

          {/* Google Login Button */}
          <button
            onClick={loginWithGoogle}
            className={`w-full py-3 mb-4 font-bold rounded-xl text-sm transition shadow-lg cursor-pointer flex items-center justify-center gap-3 border ${
              theme === 'dark' 
                ? 'bg-white hover:bg-slate-100 text-slate-900 border-slate-300' 
                : 'bg-slate-900 hover:bg-slate-800 text-white border-slate-900'
            }`}
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"/>
              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.13 0-5.78-2.11-6.73-4.96H1.15v3.15C3.12 21.32 7.23 24 12 24z"/>
              <path fill="#FBBC05" d="M5.27 14.24c-.25-.72-.38-1.49-.38-2.24s.13-1.52.38-2.24V6.61H1.15C.42 8.08 0 9.73 0 11.5s.42 3.42 1.15 4.89l4.12-3.15z"/>
              <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.23 0 3.12 2.68 1.15 6.61l4.12 3.15c.95-2.85 3.6-4.96 6.73-4.96z"/>
            </svg>
            Sign in with Google
          </button>

          <div className="text-xs text-slate-400 my-3">— or enter your name —</div>

          <form onSubmit={loginCustomUser}>
            <input
              type="text"
              value={usernameInput}
              onChange={e => setUsernameInput(e.target.value)}
              placeholder="Apna naam daalein (e.g., Aman)"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm mb-3 outline-none transition ${
                theme === 'dark' 
                  ? 'border-emerald-500/30 bg-[#050b14] text-white focus:border-emerald-400' 
                  : 'border-emerald-500/40 bg-slate-50 text-slate-900 focus:border-emerald-600'
              }`}
            />
            <button
              type="submit"
              className="w-full py-2.5 bg-gradient-to-r from-blue-600 to-emerald-600 hover:from-blue-500 hover:to-emerald-500 font-bold text-white rounded-xl text-sm transition shadow-lg cursor-pointer flex items-center justify-center gap-2"
            >
              <Sparkles className="w-4 h-4" /> Start with Custom Name
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-emerald-500/20 flex justify-center gap-4 text-xs text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5 text-emerald-500" /> Secure</span>
            <span className="flex items-center gap-1"><Cloud className="w-3.5 h-3.5 text-sky-500" /> Cloud Sync</span>
            <span className="flex items-center gap-1"><Trophy className="w-3.5 h-3.5 text-amber-500" /> Leaderboard</span>
          </div>
        </div>
      </div>
    );
  }

  // Calculate portfolio values
  let investedValue = 0;
  const holdingsMap = userData.holdings || {};
  for (const [sym, h] of Object.entries(holdingsMap)) {
    const st = stocks.find(s => s.symbol === sym);
    if (st) {
      investedValue += h.qty * st.price;
    }
  }

  const netWorth = (userData.cash || 1000) + investedValue;
  const totalPnl = netWorth - 1000;
  const totalPnlPct = ((totalPnl / 1000) * 100).toFixed(2);
  const wins = userData.stats?.wins || 0;
  const totalClosed = userData.stats?.totalClosed || 0;
  const winStreak = userData.stats?.winStreak || 0;
  const winRate = totalClosed > 0 ? ((wins / totalClosed) * 100).toFixed(0) : '0';

  const activeDiff = activeStock.price - activeStock.open;
  const activePct = ((activeDiff / activeStock.open) * 100).toFixed(2);
  const estimatedOrderTotal = +(parseFloat(qtyInput || '0') * (executionMode === 'LIMIT' && limitPriceInput ? parseFloat(limitPriceInput) : activeStock.price)).toFixed(2);

  const badgesList = userData.badges || INITIAL_BADGES;

  // Find current user's rank in leaderboard
  const currentUserRankIndex = leaderboardUsers.findIndex(u => u.uid === userData.uid || u.username === userData.username);
  const currentUserRank = currentUserRankIndex !== -1 ? currentUserRankIndex + 1 : 'Unranked';

  return (
    <div className={`min-h-screen ${bgApp} p-4 md:p-6 transition-colors`}>
      {/* Toast Box */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-[360px]">
        {toasts.map(t => (
          <div
            key={t.id}
            className={`border-l-4 text-sm p-3 rounded-lg shadow-2xl animate-slide-in flex items-start gap-2 border ${
              theme === 'dark' ? 'bg-[#0b1728] text-[#f1f5f9] border-emerald-500/20 shadow-emerald-950/50' : 'bg-white text-slate-900 border-emerald-500/30 shadow-slate-300'
            }`}
            style={{ borderLeftColor: t.color }}
          >
            <div className="flex-1" dangerouslySetInnerHTML={{ __html: t.msg }} />
          </div>
        ))}
      </div>

      <div className="max-w-[1280px] mx-auto">
        {/* Header & Navigation Bar */}
        <header className={`flex flex-wrap justify-between items-center gap-4 pb-4 border-b mb-4 ${theme === 'dark' ? 'border-emerald-500/20' : 'border-emerald-500/30'}`}>
          <div className="flex items-center gap-3">
            <img 
              src="/assets/aistudio/image_46934788.png" 
              alt="Trade Fast Logo" 
              className="w-11 h-11 rounded-xl border-2 border-emerald-500 object-cover shadow-md shadow-emerald-500/20"
            />
            <div>
              <div className="text-xl font-black text-sky-500 dark:text-sky-400 tracking-tight flex items-center gap-2">
                Trade <span className="text-emerald-500 dark:text-emerald-400">Fast</span>
              </div>
              <div className={`text-xs flex items-center gap-2 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>
                <span className={`font-semibold ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>{userData.username}</span> 
                <span className="text-[10px] bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 px-1.5 py-0.5 rounded border border-emerald-500/30 flex items-center gap-1">
                  <Cloud className="w-3 h-3 text-emerald-500 dark:text-emerald-400" /> {cloudSynced ? 'Cloud Synced' : 'Firestore Active'}
                </span>
              </div>
            </div>
          </div>

          {/* Multi-Page Navigation Tabs */}
          <div className={`flex border rounded-xl p-1 gap-1 overflow-x-auto shadow-inner ${theme === 'dark' ? 'bg-[#0b1728] border-emerald-500/20' : 'bg-white border-emerald-500/30'}`}>
            <button
              onClick={() => setActivePage('trade')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activePage === 'trade' ? 'bg-gradient-to-r from-blue-600 to-emerald-600 text-white shadow-md' : theme === 'dark' ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart2 className="w-3.5 h-3.5" /> Market & Trade
            </button>
            <button
              onClick={() => setActivePage('portfolio')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activePage === 'portfolio' ? 'bg-gradient-to-r from-blue-600 to-emerald-600 text-white shadow-md' : theme === 'dark' ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <PieIcon className="w-3.5 h-3.5" /> Portfolio
            </button>
            <button
              onClick={() => setActivePage('journal')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activePage === 'journal' ? 'bg-gradient-to-r from-blue-600 to-emerald-600 text-white shadow-md' : theme === 'dark' ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Clock className="w-3.5 h-3.5" /> Trade Journal
            </button>
            <button
              onClick={() => setActivePage('leaderboard')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activePage === 'leaderboard' ? 'bg-gradient-to-r from-blue-600 to-emerald-600 text-white shadow-md' : theme === 'dark' ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" /> Leaderboard
            </button>
            <button
              onClick={() => setActivePage('badges')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activePage === 'badges' ? 'bg-gradient-to-r from-blue-600 to-emerald-600 text-white shadow-md' : theme === 'dark' ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" /> Badges
            </button>
            <button
              onClick={() => setActivePage('learn')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activePage === 'learn' ? 'bg-gradient-to-r from-blue-600 to-emerald-600 text-white shadow-md' : theme === 'dark' ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" /> Academy
            </button>
          </div>

          <div className="flex gap-2 items-center">
            {/* Theme Toggle Button */}
            <button
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className={`p-2 rounded-xl border text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                theme === 'dark' 
                  ? 'bg-[#0b1728] hover:bg-[#11223b] border-emerald-500/30 text-amber-400' 
                  : 'bg-white hover:bg-slate-100 border-emerald-500/40 text-slate-700 shadow-xs'
              }`}
              title="Toggle Dark/Light Theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-sky-600" />}
              <span className="hidden sm:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>

            <PWAInstallButton theme={theme} />
            <button
              onClick={resetAccount}
              className={`px-3 py-1.5 border text-xs font-semibold rounded-lg transition cursor-pointer ${
                theme === 'dark' ? 'bg-[#0b1728] hover:bg-[#11223b] border-emerald-500/20 text-slate-300 hover:text-white' : 'bg-white hover:bg-slate-100 border-emerald-500/30 text-slate-700'
              }`}
            >
              Reset
            </button>
            <button
              onClick={logoutUser}
              className={`px-3 py-1.5 border text-xs font-semibold rounded-lg transition cursor-pointer ${
                theme === 'dark' ? 'bg-[#0b1728] hover:bg-[#11223b] border-red-500/30 text-red-400' : 'bg-white hover:bg-slate-100 border-red-500/40 text-red-600'
              }`}
            >
              Logout
            </button>
          </div>
        </header>

        {/* Notice Bar */}
        <div className={`border px-4 py-2.5 rounded-xl text-xs mb-4 flex justify-between items-center flex-wrap gap-2 ${
          theme === 'dark' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-emerald-50 border-emerald-500/30 text-emerald-800'
        }`}>
          <span>🌿 <strong>Trade Fast:</strong> Theme toggle enabled. Switch between Dark and Light mode instantly!</span>
          <span className="font-semibold flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span> Global Rank: #{currentUserRank}
          </span>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-4">
          <div className={`${cardBg} border rounded-xl p-3.5 shadow-sm`}>
            <div className={`text-xs mb-1 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>Available Cash</div>
            <div className={`text-lg md:text-xl font-bold ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>${(userData.cash || 1000).toFixed(2)}</div>
          </div>
          <div className={`${cardBg} border rounded-xl p-3.5 shadow-sm`}>
            <div className={`text-xs mb-1 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>Invested Value</div>
            <div className={`text-lg md:text-xl font-bold ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>${investedValue.toFixed(2)}</div>
          </div>
          <div className={`${cardBg} border rounded-xl p-3.5 shadow-sm`}>
            <div className={`text-xs mb-1 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>Total Net Worth</div>
            <div className="text-lg md:text-xl font-bold text-sky-500 dark:text-sky-400">${netWorth.toFixed(2)}</div>
          </div>
          <div className={`${cardBg} border rounded-xl p-3.5 shadow-sm`}>
            <div className={`text-xs mb-1 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>Net Profit / Loss</div>
            <div className={`text-lg md:text-xl font-bold ${totalPnl >= 0 ? 'text-emerald-500 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'}`}>
              {totalPnl >= 0 ? '+' : ''}${totalPnl.toFixed(2)} ({totalPnlPct}%)
            </div>
          </div>
          <div className={`${cardBg} border rounded-xl p-3.5 col-span-2 sm:col-span-1 shadow-sm`}>
            <div className={`text-xs mb-1 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>Win Rate & Streak</div>
            <div className="text-lg md:text-xl font-bold text-amber-500 dark:text-amber-400">{winRate}% ({winStreak} streak)</div>
          </div>
        </div>

        {/* PAGE 1: MARKET & TRADE (Dashboard) */}
        {activePage === 'trade' && (
          <div className="grid grid-cols-1 lg:grid-cols-[2.1fr_1fr] gap-4">
            {/* LEFT COLUMN: Charts & Holdings */}
            <div>
              {/* Chart Panel */}
              <div className={`${cardBg} border rounded-2xl p-4 mb-4`}>
                <div className="flex justify-between items-center flex-wrap gap-2 mb-3">
                  <div className="text-sm font-bold flex items-center gap-2 text-sky-500 dark:text-sky-400">
                    <BarChart2 className="w-4 h-4 text-emerald-500 dark:text-emerald-400" /> Select Market
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      onClick={() => openAlertModalForStock(activeStock.symbol)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer flex items-center gap-1.5 ${
                        theme === 'dark'
                          ? 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-amber-300'
                          : 'bg-amber-50 hover:bg-amber-100 border-amber-500/40 text-amber-700'
                      }`}
                    >
                      <Bell className="w-3.5 h-3.5" /> Set Price Alert
                    </button>
                    <div className={`text-xs font-semibold ${activeDiff >= 0 ? 'text-emerald-500 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'}`}>
                      {activeDiff >= 0 ? '▲' : '▼'} ${activeStock.price.toFixed(2)} ({activePct}%)
                    </div>
                  </div>
                </div>

                {/* Stock Chips */}
                <div className="flex gap-2.5 overflow-x-auto pb-2 mb-3 pt-1 px-0.5 scrollbar-thin">
                  {stocks.map(s => {
                    const diff = s.price - s.open;
                    const pct = ((diff / s.open) * 100).toFixed(2);
                    const isSelected = s.symbol === activeStock.symbol;
                    const stockAlerts = (userData.priceAlerts || []).filter(a => a.symbol === s.symbol);
                    const activeAlerts = stockAlerts.filter(a => !a.triggered);
                    const triggeredHighlights = stockAlerts.filter(a => a.triggered && !a.acknowledged);
                    const isAlertHighlighted = triggeredHighlights.length > 0;

                    return (
                      <div
                        key={s.symbol}
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          setSelectedSymbol(s.symbol);
                          setSlInput('');
                          setTpInput('');
                          setLimitPriceInput(s.price.toFixed(2));
                        }}
                        onKeyDown={e => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedSymbol(s.symbol);
                            setSlInput('');
                            setTpInput('');
                            setLimitPriceInput(s.price.toFixed(2));
                          }
                        }}
                        className={`relative min-w-[148px] p-2.5 rounded-xl border text-left cursor-pointer transition select-none ${
                          isAlertHighlighted
                            ? 'border-amber-400 bg-amber-500/15 ring-2 ring-amber-400/80 shadow-lg shadow-amber-500/25'
                            : isSelected
                              ? 'border-emerald-500 bg-emerald-500/15 shadow-sm'
                              : theme === 'dark'
                                ? 'border-emerald-500/20 bg-[#050b14] hover:border-emerald-500/50'
                                : 'border-emerald-500/30 bg-slate-50 hover:border-emerald-500/60'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1">
                          <div className={`font-bold text-xs flex items-center gap-1 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
                            {s.symbol}
                            {isAlertHighlighted && (
                              <span className="inline-block w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                            )}
                          </div>
                          <button
                            type="button"
                            title={`Set Price Alert for ${s.symbol}`}
                            onClick={e => {
                              e.stopPropagation();
                              openAlertModalForStock(s.symbol);
                            }}
                            className={`p-1 rounded-md transition cursor-pointer ${
                              isAlertHighlighted
                                ? 'bg-amber-400 text-slate-950 animate-bounce'
                                : activeAlerts.length > 0
                                  ? 'bg-sky-500/20 text-sky-400 hover:bg-sky-500/30'
                                  : theme === 'dark'
                                    ? 'text-slate-500 hover:text-amber-300 hover:bg-white/5'
                                    : 'text-slate-400 hover:text-amber-600 hover:bg-slate-200/70'
                            }`}
                          >
                            {isAlertHighlighted ? <BellRing className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
                          </button>
                        </div>

                        <div className={`text-xs mt-1 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-700'}`}>
                          ${s.price.toFixed(2)}
                          <span className={`block text-[10px] ${diff >= 0 ? 'text-emerald-500 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'}`}>
                            {diff >= 0 ? '+' : ''}{pct}%
                          </span>
                        </div>

                        {isAlertHighlighted ? (
                          <div className="mt-1.5 flex items-center justify-between gap-1 bg-amber-400/20 border border-amber-400/50 rounded-md px-1.5 py-0.5">
                            <span className="text-[9px] font-extrabold text-amber-500 dark:text-amber-300 truncate">
                              🔔 HIT ${triggeredHighlights[0].targetPrice.toFixed(2)}
                            </span>
                            <button
                              type="button"
                              title="Dismiss highlight"
                              onClick={e => {
                                e.stopPropagation();
                                dismissSymbolHighlights(s.symbol);
                              }}
                              className="text-amber-500 dark:text-amber-300 hover:opacity-70 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ) : activeAlerts.length > 0 ? (
                          <div className="mt-1.5 text-[9px] font-semibold text-sky-500 dark:text-sky-400 truncate">
                            🔔 {activeAlerts.length} alert{activeAlerts.length > 1 ? 's' : ''} ({activeAlerts[0].condition === 'ABOVE' ? '≥' : '≤'} ${activeAlerts[0].targetPrice.toFixed(2)})
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                  <button
                    onClick={() => setShowAddCompanyModal(true)}
                    className={`min-w-[130px] p-2.5 rounded-xl border text-center cursor-pointer transition flex flex-col items-center justify-center border-dashed ${
                      theme === 'dark' ? 'border-emerald-500/40 bg-[#050b14]/50 hover:bg-[#050b14] text-emerald-400' : 'border-emerald-500/50 bg-slate-50 hover:bg-slate-100 text-emerald-700'
                    }`}
                  >
                    <div className="text-lg font-bold mb-0.5">+</div>
                    <div className="text-[11px] font-semibold">Add Company</div>
                  </button>
                </div>

                {/* Chart Mode Switcher & RSI Toggle */}
                <div className="flex justify-between items-center flex-wrap gap-2 mb-2">
                  <div className="flex gap-2">
                    <button
                      onClick={() => setChartMode('candle')}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition ${
                        chartMode === 'candle'
                          ? 'bg-gradient-to-r from-blue-600 to-emerald-600 text-white border-transparent shadow-sm'
                          : theme === 'dark' ? 'bg-[#050b14] text-slate-400 border-emerald-500/20' : 'bg-slate-100 text-slate-600 border-emerald-500/30'
                      }`}
                    >
                      🕯️ Practice Candlestick
                    </button>
                    <button
                      onClick={() => setChartMode('tv')}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition ${
                        chartMode === 'tv'
                          ? 'bg-gradient-to-r from-blue-600 to-emerald-600 text-white border-transparent shadow-sm'
                          : theme === 'dark' ? 'bg-[#050b14] text-slate-400 border-emerald-500/20' : 'bg-slate-100 text-slate-600 border-emerald-500/30'
                      }`}
                    >
                      🌐 TradingView Real Chart
                    </button>
                  </div>

                  {chartMode === 'candle' && (
                    <button
                      onClick={() => setShowRsi(!showRsi)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition ${
                        showRsi
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-bold shadow-sm'
                          : theme === 'dark' ? 'bg-[#050b14] text-slate-400 border-emerald-500/20' : 'bg-slate-100 text-slate-600 border-emerald-500/30'
                      }`}
                    >
                      📊 RSI (14) {showRsi ? 'ON' : 'OFF'}
                    </button>
                  )}
                </div>

                {/* Practice Candlestick View */}
                {chartMode === 'candle' && (
                  <div>
                    <div className={`flex gap-4 text-[11px] mb-2 flex-wrap ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>
                      <span><strong className="text-emerald-500 dark:text-emerald-400">▮</strong> Bullish</span>
                      <span><strong className="text-red-500 dark:text-red-400">▮</strong> Bearish</span>
                      <span><strong className="text-sky-500 dark:text-sky-400">—</strong> 9-EMA</span>
                      <span><strong className="text-sky-500 dark:text-sky-400">---</strong> Avg Buy</span>
                      <span><strong className="text-emerald-500 dark:text-emerald-400">---</strong> Target</span>
                      <span><strong className="text-red-500 dark:text-red-400">---</strong> Stop-Loss</span>
                      <span><strong className="text-amber-500 dark:text-amber-400">---</strong> Price Alert</span>
                    </div>
                    <canvas ref={canvasRef} className={`w-full rounded-xl border block mb-2 ${theme === 'dark' ? 'bg-[#050b14] border-emerald-500/25' : 'bg-slate-50 border-emerald-500/30'}`} />
                    
                    {showRsi && (
                      <div className="mt-2">
                        <div className={`text-[11px] mb-1 font-semibold ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>Relative Strength Index (RSI 14)</div>
                        <canvas ref={rsiCanvasRef} className={`w-full h-[110px] rounded-xl border block ${theme === 'dark' ? 'bg-[#050b14] border-emerald-500/25' : 'bg-slate-50 border-emerald-500/30'}`} />
                      </div>
                    )}
                  </div>
                )}

                {/* TradingView Widget View */}
                <div
                  ref={tvContainerRef}
                  style={{ display: chartMode === 'tv' ? 'block' : 'none', height: '380px', width: '100%' }}
                  className={`rounded-xl overflow-hidden border ${theme === 'dark' ? 'border-emerald-500/25 bg-[#050b14]' : 'border-emerald-500/30 bg-slate-50'}`}
                />
              </div>

              {/* Holdings Panel */}
              <div className={`${cardBg} border rounded-2xl p-4 mb-4`}>
                <div className="text-sm font-bold mb-3 flex items-center gap-2 text-emerald-500 dark:text-emerald-400">
                  <Layers className="w-4 h-4 text-emerald-500 dark:text-emerald-400" /> Active Holdings (Auto SL & Target Monitored)
                </div>
                <div className="overflow-x-auto">
                  {Object.keys(holdingsMap).length > 0 ? (
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className={`border-b ${theme === 'dark' ? 'border-emerald-500/25 text-slate-400' : 'border-emerald-500/30 text-slate-600'}`}>
                          <th className="py-2 px-2">Stock</th>
                          <th className="py-2 px-2">Qty</th>
                          <th className="py-2 px-2">Avg Price</th>
                          <th className="py-2 px-2">LTP</th>
                          <th className="py-2 px-2">SL</th>
                          <th className="py-2 px-2">Target</th>
                          <th className="py-2 px-2">P&L</th>
                          <th className="py-2 px-2">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(holdingsMap).map(([sym, h]) => {
                          const st = stocks.find(s => s.symbol === sym) || activeStock;
                          const currVal = h.qty * st.price;
                          const pnl = currVal - (h.qty * h.avgPrice);
                          return (
                            <tr key={sym} className={`border-b ${theme === 'dark' ? 'border-emerald-500/10 hover:bg-[#11223b]/50' : 'border-emerald-500/20 hover:bg-slate-100'}`}>
                              <td className={`py-2.5 px-2 font-bold ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>{sym}</td>
                              <td className={`py-2.5 px-2 ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`}>{h.qty}</td>
                              <td className={`py-2.5 px-2 ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`}>${h.avgPrice.toFixed(2)}</td>
                              <td className={`py-2.5 px-2 ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`}>${st.price.toFixed(2)}</td>
                              <td className="py-2.5 px-2 text-red-500 dark:text-red-400">{h.sl ? '$' + h.sl : '-'}</td>
                              <td className="py-2.5 px-2 text-emerald-500 dark:text-emerald-400">{h.tp ? '$' + h.tp : '-'}</td>
                              <td className={`py-2.5 px-2 font-semibold ${pnl >= 0 ? 'text-emerald-500 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'}`}>
                                {pnl >= 0 ? '+' : ''}${pnl.toFixed(2)}
                              </td>
                              <td className="py-2.5 px-2">
                                <button
                                  onClick={() => closePosition(sym, h.qty, 'MANUAL SELL')}
                                  className={`px-2.5 py-1 border rounded-lg text-xs cursor-pointer transition ${
                                    theme === 'dark' ? 'bg-[#050b14] hover:bg-[#11223b] border-emerald-500/30 text-slate-300 hover:text-white' : 'bg-slate-100 hover:bg-slate-200 border-emerald-500/40 text-slate-700'
                                  }`}
                                >
                                  Exit
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  ) : (
                    <div className={`text-center py-6 text-xs ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                      Koi active trade nahi hai. Upar se stock select karke BUY karein!
                    </div>
                  )}
                </div>
              </div>

              {/* Pending Orders Panel */}
              <div className={`${cardBg} border rounded-2xl p-4 mb-4`}>
                <div className="text-sm font-bold mb-3 flex items-center gap-2 text-sky-500 dark:text-sky-400">
                  <Target className="w-4 h-4 text-sky-500 dark:text-sky-400" /> Pending Limit Orders
                </div>
                <div className="overflow-x-auto">
                  {userData.pendingOrders && userData.pendingOrders.length > 0 ? (
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className={`border-b ${theme === 'dark' ? 'border-emerald-500/25 text-slate-400' : 'border-emerald-500/30 text-slate-600'}`}>
                          <th className="py-2 px-2">Time</th>
                          <th className="py-2 px-2">Type</th>
                          <th className="py-2 px-2">Stock</th>
                          <th className="py-2 px-2">Qty</th>
                          <th className="py-2 px-2">Limit Price</th>
                          <th className="py-2 px-2">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {userData.pendingOrders.map(po => (
                          <tr key={po.id} className={`border-b ${theme === 'dark' ? 'border-emerald-500/10' : 'border-emerald-500/20'}`}>
                            <td className={`py-2 px-2 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>{po.time}</td>
                            <td className="py-2 px-2 font-bold text-sky-500 dark:text-sky-400">{po.type} LIMIT</td>
                            <td className={`py-2 px-2 font-bold ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>{po.symbol}</td>
                            <td className={`py-2 px-2 ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`}>{po.qty}</td>
                            <td className="py-2 px-2 text-amber-500 dark:text-amber-400">${po.limitPrice.toFixed(2)}</td>
                            <td className="py-2 px-2">
                              <button
                                onClick={() => cancelPendingOrder(po.id)}
                                className={`px-2.5 py-1 border rounded-lg text-xs cursor-pointer transition ${
                                  theme === 'dark' ? 'bg-[#050b14] hover:bg-[#11223b] border-red-500/30 text-red-400 hover:text-white' : 'bg-slate-100 hover:bg-slate-200 border-red-500/40 text-red-600'
                                }`}
                              >
                                Cancel
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <div className={`text-center py-5 text-xs ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                      Koi pending limit order nahi hai. Limit order set karke automatic execution test karein!
                    </div>
                  )}
                </div>
              </div>

              {/* Price Alerts Panel */}
              <div className={`${cardBg} border rounded-2xl p-4`}>
                <div className="flex justify-between items-center flex-wrap gap-2 mb-3">
                  <div className="text-sm font-bold flex items-center gap-2 text-amber-500 dark:text-amber-400">
                    <Bell className="w-4 h-4 text-amber-500 dark:text-amber-400" /> Price Alerts
                  </div>
                  <button
                    onClick={() => openAlertModalForStock(activeStock.symbol)}
                    className="px-3 py-1 bg-gradient-to-r from-blue-600 to-emerald-600 hover:opacity-90 text-white text-xs font-bold rounded-lg transition cursor-pointer flex items-center gap-1"
                  >
                    + New Alert
                  </button>
                </div>
                <div className="overflow-x-auto">
                  {userData.priceAlerts && userData.priceAlerts.length > 0 ? (
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className={`border-b ${theme === 'dark' ? 'border-emerald-500/25 text-slate-400' : 'border-emerald-500/30 text-slate-600'}`}>
                          <th className="py-2 px-2">Stock</th>
                          <th className="py-2 px-2">Condition</th>
                          <th className="py-2 px-2">Target Price</th>
                          <th className="py-2 px-2">Current LTP</th>
                          <th className="py-2 px-2">Status</th>
                          <th className="py-2 px-2">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {userData.priceAlerts.map(alert => {
                          const st = stocks.find(s => s.symbol === alert.symbol);
                          const isHighlighted = alert.triggered && !alert.acknowledged;
                          return (
                            <tr
                              key={alert.id}
                              className={`border-b transition ${
                                isHighlighted
                                  ? 'bg-amber-500/15 border-amber-400/40'
                                  : theme === 'dark' ? 'border-emerald-500/10' : 'border-emerald-500/20'
                              }`}
                            >
                              <td className={`py-2.5 px-2 font-bold ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>{alert.symbol}</td>
                              <td className="py-2.5 px-2">
                                <span className={`font-semibold ${alert.condition === 'ABOVE' ? 'text-emerald-500 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'}`}>
                                  {alert.condition === 'ABOVE' ? '▲ Rises Above (≥)' : '▼ Drops Below (≤)'}
                                </span>
                              </td>
                              <td className="py-2.5 px-2 font-bold text-amber-500 dark:text-amber-400">${alert.targetPrice.toFixed(2)}</td>
                              <td className={`py-2.5 px-2 ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`}>
                                {st ? `$${st.price.toFixed(2)}` : '-'}
                              </td>
                              <td className="py-2.5 px-2">
                                {alert.triggered ? (
                                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                    isHighlighted
                                      ? 'bg-amber-400 text-slate-950 animate-pulse'
                                      : theme === 'dark' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-100 text-emerald-700'
                                  }`}>
                                    {isHighlighted ? `🔔 HIT @ $${(alert.triggeredPrice ?? alert.targetPrice).toFixed(2)}` : `✅ Hit (${alert.triggeredAt})`}
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-sky-500/20 text-sky-500 dark:text-sky-300">
                                    👀 Watching
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-2 flex items-center gap-1.5">
                                {isHighlighted && (
                                  <button
                                    onClick={() => dismissAlertHighlight(alert.id)}
                                    className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-amber-500/20 hover:bg-amber-500/30 text-amber-500 dark:text-amber-300 cursor-pointer transition"
                                  >
                                    Dismiss
                                  </button>
                                )}
                                {alert.triggered && (
                                  <button
                                    onClick={() => rearmPriceAlert(alert.id)}
                                    className={`px-2 py-1 border rounded-lg text-[11px] cursor-pointer transition ${
                                      theme === 'dark' ? 'bg-[#050b14] hover:bg-[#11223b] border-sky-500/30 text-sky-400' : 'bg-slate-100 hover:bg-slate-200 border-sky-500/40 text-sky-700'
                                    }`}
                                  >
                                    Re-arm
                                  </button>
                                )}
                                <button
                                  onClick={() => deletePriceAlert(alert.id)}
                                  title="Delete alert"
                                  className={`p-1 border rounded-lg cursor-pointer transition ${
                                    theme === 'dark' ? 'bg-[#050b14] hover:bg-[#11223b] border-red-500/30 text-red-400 hover:text-white' : 'bg-slate-100 hover:bg-slate-200 border-red-500/40 text-red-600'
                                  }`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  ) : (
                    <div className={`text-center py-5 text-xs ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                      Koi price alert set nahi hai. Kisi bhi stock card ke 🔔 icon ya "+ New Alert" par click karke alert lagayein!
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Trade Box */}
            <div>
              <div className={`${cardBg} border rounded-2xl p-4 mb-4 shadow-sm`}>
                <div className="text-sm font-bold mb-3 flex items-center justify-between text-sky-500 dark:text-sky-400">
                  <span>⚡ Trade Box: <span className="text-emerald-500 dark:text-emerald-400">{activeStock.symbol}</span></span>
                </div>

                {/* Order Mode Toggle (Market vs Limit) */}
                <div className="grid grid-cols-2 gap-2 mb-3">
                  <button
                    onClick={() => setExecutionMode('MARKET')}
                    className={`py-1.5 rounded-lg font-bold text-xs cursor-pointer border transition ${
                      executionMode === 'MARKET'
                        ? 'bg-sky-500 text-slate-950 border-sky-400 shadow-sm'
                        : theme === 'dark' ? 'bg-[#050b14] text-slate-400 border-emerald-500/20' : 'bg-slate-100 text-slate-600 border-emerald-500/30'
                    }`}
                  >
                    ⚡ Market Order
                  </button>
                  <button
                    onClick={() => {
                      setExecutionMode('LIMIT');
                      if (!limitPriceInput) setLimitPriceInput(activeStock.price.toFixed(2));
                    }}
                    className={`py-1.5 rounded-lg font-bold text-xs cursor-pointer border transition ${
                      executionMode === 'LIMIT'
                        ? 'bg-sky-500 text-slate-950 border-sky-400 shadow-sm'
                        : theme === 'dark' ? 'bg-[#050b14] text-slate-400 border-emerald-500/20' : 'bg-slate-100 text-slate-600 border-emerald-500/30'
                    }`}
                  >
                    🎯 Limit Order
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 mb-3">
                  <button
                    onClick={() => setOrderType('BUY')}
                    className={`py-2 rounded-xl font-bold text-xs cursor-pointer border transition ${
                      orderType === 'BUY'
                        ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500 shadow-sm'
                        : theme === 'dark' ? 'bg-[#050b14] text-slate-400 border-emerald-500/20' : 'bg-slate-100 text-slate-600 border-emerald-500/30'
                    }`}
                  >
                    BUY
                  </button>
                  <button
                    onClick={() => setOrderType('SELL')}
                    className={`py-2 rounded-xl font-bold text-xs cursor-pointer border transition ${
                      orderType === 'SELL'
                        ? 'bg-red-500/20 text-red-600 dark:text-red-400 border-red-500 shadow-sm'
                        : theme === 'dark' ? 'bg-[#050b14] text-slate-400 border-emerald-500/20' : 'bg-slate-100 text-slate-600 border-emerald-500/30'
                    }`}
                  >
                    SELL
                  </button>
                </div>

                <div className={`text-[11px] mb-1 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>Live Practice Price</div>
                <div className={`text-2xl font-black mb-3 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>${activeStock.price.toFixed(2)}</div>

                {executionMode === 'LIMIT' && (
                  <div className="mb-3">
                    <label className={`text-[11px] block mb-1 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>Target Limit Entry Price ($)</label>
                    <input
                      type="number"
                      value={limitPriceInput}
                      onChange={e => setLimitPriceInput(e.target.value)}
                      placeholder="e.g. 220"
                      step="0.1"
                      className={`w-full px-3 py-2 rounded-xl border text-sm outline-none transition ${
                        theme === 'dark' ? 'border-emerald-500/30 bg-[#050b14] text-white focus:border-emerald-400' : 'border-emerald-500/40 bg-slate-50 text-slate-900 focus:border-emerald-600'
                      }`}
                    />
                  </div>
                )}

                <div className={`text-[11px] mb-1 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>Quantity (Shares)</div>
                <input
                  type="number"
                  value={qtyInput}
                  onChange={e => setQtyInput(e.target.value)}
                  min="0.01"
                  step="0.1"
                  className={`w-full px-3 py-2 rounded-xl border text-sm mb-3 outline-none transition ${
                    theme === 'dark' ? 'border-emerald-500/30 bg-[#050b14] text-white focus:border-emerald-400' : 'border-emerald-500/40 bg-slate-50 text-slate-900 focus:border-emerald-600'
                  }`}
                />

                {orderType === 'BUY' && (
                  <div className="grid grid-cols-2 gap-2 mb-3">
                    <div>
                      <label className={`text-[11px] block mb-1 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>Stop-Loss ($) <small>(Opt)</small></label>
                      <input
                        type="number"
                        value={slInput}
                        onChange={e => setSlInput(e.target.value)}
                        placeholder="e.g. 215"
                        step="0.1"
                        className={`w-full px-3 py-2 rounded-xl border text-xs outline-none transition ${
                          theme === 'dark' ? 'border-emerald-500/30 bg-[#050b14] text-white focus:border-emerald-400' : 'border-emerald-500/40 bg-slate-50 text-slate-900 focus:border-emerald-600'
                        }`}
                      />
                    </div>
                    <div>
                      <label className={`text-[11px] block mb-1 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>Target ($) <small>(Opt)</small></label>
                      <input
                        type="number"
                        value={tpInput}
                        onChange={e => setTpInput(e.target.value)}
                        placeholder="e.g. 240"
                        step="0.1"
                        className={`w-full px-3 py-2 rounded-xl border text-xs outline-none transition ${
                          theme === 'dark' ? 'border-emerald-500/30 bg-[#050b14] text-white focus:border-emerald-400' : 'border-emerald-500/40 bg-slate-50 text-slate-900 focus:border-emerald-600'
                        }`}
                      />
                    </div>
                  </div>
                )}

                <div className={`flex justify-between text-xs my-1.5 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                  <span>Estimated Order Value:</span>
                  <strong className={theme === 'dark' ? 'text-white' : 'text-slate-900'}>${estimatedOrderTotal.toFixed(2)}</strong>
                </div>
                <div className={`flex justify-between text-xs mb-3 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                  <span>Current Holding:</span>
                  <strong className={theme === 'dark' ? 'text-white' : 'text-slate-900'}>{activeHolding?.qty || 0} shares</strong>
                </div>

                <button
                  onClick={executeOrder}
                  className={`w-full py-3 font-bold rounded-xl text-sm transition cursor-pointer shadow-lg ${
                    orderType === 'BUY'
                      ? 'bg-gradient-to-r from-emerald-600 to-green-600 hover:opacity-90 text-white shadow-emerald-950/40'
                      : 'bg-red-600 hover:bg-red-500 text-white shadow-red-950/40'
                  }`}
                >
                  {executionMode === 'MARKET' ? (orderType === 'BUY' ? 'BUY NOW' : 'SELL NOW') : `PLACE LIMIT ${orderType}`}
                </button>

                {tradeMsg.text && (
                  <div className="text-xs mt-2.5 text-center font-medium" style={{ color: tradeMsg.color }}>
                    {tradeMsg.text}
                  </div>
                )}
              </div>

              <div className={`${cardBg} border rounded-2xl p-4 text-center`}>
                <div className={`text-xs mb-2 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>Want to view Global Leaderboard rankings?</div>
                <button
                  onClick={() => setActivePage('leaderboard')}
                  className="w-full py-2.5 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-600 dark:text-emerald-300 font-bold rounded-xl text-xs transition cursor-pointer"
                >
                  Open Leaderboard ➔
                </button>
              </div>
            </div>
          </div>
        )}

        {/* PAGE 2: PORTFOLIO & ALLOCATION */}
        {activePage === 'portfolio' && (
          <div className="space-y-4">
            <div className={`${cardBg} border rounded-2xl p-6`}>
              <h2 className="text-lg font-bold mb-1 flex items-center gap-2 text-sky-500 dark:text-sky-400">
                <PieIcon className="w-5 h-5 text-emerald-500 dark:text-emerald-400" /> Portfolio & Asset Allocation
              </h2>
              <p className={`text-xs mb-6 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>Detailed breakdown of your virtual cash vs active stock holdings and net worth growth.</p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                <div className={`${innerBg} border rounded-2xl p-4 flex flex-col items-center justify-center`}>
                  <div className={`text-xs font-bold mb-2 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>Asset Distribution Doughnut</div>
                  <canvas ref={allocationCanvasRef} className="w-[240px] h-[180px] block" />
                </div>
                <div className={`${innerBg} border rounded-2xl p-4`}>
                  <div className={`text-xs font-bold mb-3 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>Net Worth Growth Trajectory</div>
                  <canvas ref={netWorthCanvasRef} className="w-full h-[180px] block" />
                </div>
              </div>
            </div>

            <div className={`${cardBg} border rounded-2xl p-6`}>
              <h3 className="text-sm font-bold mb-3 flex items-center gap-2 text-emerald-500 dark:text-emerald-400">
                <Layers className="w-4 h-4 text-emerald-500 dark:text-emerald-400" /> All Active Portfolio Assets
              </h3>
              <div className="overflow-x-auto">
                {Object.keys(holdingsMap).length > 0 ? (
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className={`border-b ${theme === 'dark' ? 'border-emerald-500/25 text-slate-400' : 'border-emerald-500/30 text-slate-600'}`}>
                        <th className="py-2 px-3">Stock Symbol</th>
                        <th className="py-2 px-3">Quantity</th>
                        <th className="py-2 px-3">Average Buy Price</th>
                        <th className="py-2 px-3">Current LTP</th>
                        <th className="py-2 px-3">Current Market Value</th>
                        <th className="py-2 px-3">Unrealized P&L</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(holdingsMap).map(([sym, h]) => {
                        const st = stocks.find(s => s.symbol === sym) || activeStock;
                        const currVal = h.qty * st.price;
                        const pnl = currVal - (h.qty * h.avgPrice);
                        return (
                          <tr key={sym} className={`border-b ${theme === 'dark' ? 'border-emerald-500/10 hover:bg-[#11223b]/50' : 'border-emerald-500/20 hover:bg-slate-100'}`}>
                            <td className={`py-3 px-3 font-bold text-sm ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>{sym}</td>
                            <td className={`py-3 px-3 ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`}>{h.qty}</td>
                            <td className={`py-3 px-3 ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`}>${h.avgPrice.toFixed(2)}</td>
                            <td className={`py-3 px-3 ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`}>${st.price.toFixed(2)}</td>
                            <td className={`py-3 px-3 font-semibold ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>${currVal.toFixed(2)}</td>
                            <td className={`py-3 px-3 font-bold ${pnl >= 0 ? 'text-emerald-500 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'}`}>
                              {pnl >= 0 ? '+' : ''}${pnl.toFixed(2)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                ) : (
                  <div className={`text-center py-8 text-xs ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                    No active portfolio holdings right now. Go to Market & Trade page to buy assets!
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* PAGE 3: TRADE JOURNAL & HISTORY */}
        {activePage === 'journal' && (
          <div className={`${cardBg} border rounded-2xl p-6`}>
            <h2 className="text-lg font-bold mb-1 flex items-center gap-2 text-sky-500 dark:text-sky-400">
              <Clock className="w-5 h-5 text-amber-500 dark:text-amber-400" /> Complete Trade Journal & History
            </h2>
            <p className={`text-xs mb-6 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>Review your past market entries, exits, stop-loss triggers, and target completions.</p>

            <div className="overflow-x-auto">
              {userData.history && userData.history.length > 0 ? (
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className={`border-b ${theme === 'dark' ? 'border-emerald-500/25 text-slate-400' : 'border-emerald-500/30 text-slate-600'}`}>
                      <th className="py-3 px-3">Execution Time</th>
                      <th className="py-3 px-3">Order Type / Status</th>
                      <th className="py-3 px-3">Stock Symbol</th>
                      <th className="py-3 px-3">Quantity</th>
                      <th className="py-3 px-3">Executed Price</th>
                      <th className="py-3 px-3">Realized P&L</th>
                    </tr>
                  </thead>
                  <tbody>
                    {userData.history.map(t => {
                      const isBuy = t.type.includes('BUY');
                      const isTarget = t.type.includes('TARGET');
                      return (
                        <tr key={t.id} className={`border-b ${theme === 'dark' ? 'border-emerald-500/10 hover:bg-[#11223b]/50' : 'border-emerald-500/20 hover:bg-slate-100'}`}>
                          <td className={`py-3 px-3 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>{t.time}</td>
                          <td className={`py-3 px-3 font-bold ${isBuy || isTarget ? 'text-emerald-500 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'}`}>
                            {t.type}
                          </td>
                          <td className={`py-3 px-3 font-semibold ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>{t.symbol}</td>
                          <td className={`py-3 px-3 ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`}>{t.qty}</td>
                          <td className={`py-3 px-3 ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`}>${t.price.toFixed(2)}</td>
                          <td className={`py-3 px-3 font-bold ${t.pnl !== null ? (t.pnl >= 0 ? 'text-emerald-500 dark:text-emerald-400' : 'text-red-500 dark:text-red-400') : theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                            {t.pnl !== null ? `${t.pnl >= 0 ? '+' : ''}$${t.pnl.toFixed(2)}` : '-'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <div className={`text-center py-12 text-xs ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                  Abhi koi trade history nahi hai. Market & Trade page se trades execute karein!
                </div>
              )}
            </div>
          </div>
        )}

        {/* PAGE 4: GLOBAL LEADERBOARD */}
        {activePage === 'leaderboard' && (
          <div className={`${cardBg} border rounded-2xl p-6`}>
            <div className="flex justify-between items-center flex-wrap gap-3 mb-6">
              <div>
                <h2 className="text-lg font-bold flex items-center gap-2 text-sky-500 dark:text-sky-400">
                  <Users className="w-5 h-5 text-emerald-500 dark:text-emerald-400" /> Global Top Traders Leaderboard
                </h2>
                <p className={`text-xs mt-1 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>Live ranking of top traders ordered by highest Net Worth across the Firestore database.</p>
              </div>
              <div className={`${innerBg} border px-4 py-2 rounded-xl text-xs`}>
                <span className={theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}>Your Global Rank: </span>
                <strong className="text-emerald-500 dark:text-emerald-400 font-bold">#{currentUserRank}</strong>
              </div>
            </div>

            <div className="overflow-x-auto">
              {leaderboardUsers.length > 0 ? (
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className={`border-b ${theme === 'dark' ? 'border-emerald-500/25 text-slate-400' : 'border-emerald-500/30 text-slate-600'}`}>
                      <th className="py-3 px-3">Rank</th>
                      <th className="py-3 px-3">Trader Name</th>
                      <th className="py-3 px-3">Total Net Worth</th>
                      <th className="py-3 px-3">Win Rate %</th>
                      <th className="py-3 px-3">Total Trades</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leaderboardUsers.map((u, idx) => {
                      const isMe = u.uid === userData.uid || u.username === userData.username;
                      const rank = idx + 1;
                      let badgeIcon = `#${rank}`;
                      if (rank === 1) badgeIcon = '🥇 #1';
                      if (rank === 2) badgeIcon = '🥈 #2';
                      if (rank === 3) badgeIcon = '🥉 #3';

                      return (
                        <tr 
                          key={u.uid || idx} 
                          className={`border-b transition ${
                            isMe 
                              ? 'bg-emerald-500/20 border-l-4 border-l-emerald-500 font-bold' 
                              : theme === 'dark' ? 'border-emerald-500/10 hover:bg-[#11223b]/50' : 'border-emerald-500/20 hover:bg-slate-100'
                          }`}
                        >
                          <td className="py-3 px-3 font-bold text-amber-500 dark:text-amber-400">{badgeIcon}</td>
                          <td className="py-3 px-3 flex items-center gap-2.5">
                            <img src={u.avatar} alt={u.username} className="w-7 h-7 rounded-full object-cover border border-emerald-500/40" />
                            <span className={`font-semibold ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>{u.username} {isMe && '(You)'}</span>
                          </td>
                          <td className="py-3 px-3 font-bold text-sky-500 dark:text-sky-400">${u.netWorth.toFixed(2)}</td>
                          <td className="py-3 px-3 text-emerald-500 dark:text-emerald-400">{u.winRate}</td>
                          <td className={`py-3 px-3 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-700'}`}>{u.totalTrades}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <div className={`text-center py-12 text-xs ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                  Loading leaderboard rankings from Firestore...
                </div>
              )}
            </div>
          </div>
        )}

        {/* PAGE 5: BADGES & ACHIEVEMENTS */}
        {activePage === 'badges' && (
          <div className={`${cardBg} border rounded-2xl p-6`}>
            <h2 className="text-lg font-bold mb-1 flex items-center gap-2 text-sky-500 dark:text-sky-400">
              <Trophy className="w-5 h-5 text-amber-500 dark:text-amber-400" /> Trader Achievements & Milestones
            </h2>
            <p className={`text-xs mb-6 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>Unlock exclusive trading badges as you master paper trading and portfolio growth!</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {badgesList.map(b => (
                <div 
                  key={b.id}
                  className={`p-5 rounded-2xl border flex flex-col items-center text-center transition ${
                    b.unlocked 
                      ? 'bg-emerald-500/15 border-emerald-500 shadow-lg shadow-emerald-950/40' 
                      : theme === 'dark' ? 'bg-[#050b14] border-emerald-500/20 opacity-60' : 'bg-slate-50 border-emerald-500/30 opacity-60'
                  }`}
                >
                  <div className="text-4xl mb-3">{b.icon}</div>
                  <div className={`font-bold text-sm mb-1 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>{b.title}</div>
                  <div className={`text-xs mb-4 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>{b.desc}</div>
                  <div className={`text-[10px] px-2.5 py-1 rounded-full font-bold uppercase ${
                    b.unlocked ? 'bg-emerald-500 text-slate-950 font-extrabold' : theme === 'dark' ? 'bg-[#11223b] text-slate-400' : 'bg-slate-200 text-slate-600'
                  }`}>
                    {b.unlocked ? 'Unlocked 🏆' : 'Locked 🔒'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* PAGE 6: TRADING ACADEMY & LEARN */}
        {activePage === 'learn' && (
          <div className={`${cardBg} border rounded-2xl p-6`}>
            <h2 className="text-lg font-bold mb-1 flex items-center gap-2 text-sky-500 dark:text-sky-400">
              <BookOpen className="w-5 h-5 text-sky-500 dark:text-sky-400" /> Trading Academy & Masterclass
            </h2>
            <p className={`text-xs mb-6 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>Learn professional candlestick analysis, risk management, and order types.</p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className={`${innerBg} border rounded-xl p-5`}>
                <div className={`font-bold text-sm mb-2 flex items-center gap-2 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
                  <span>🕯️</span> Candlestick Patterns 101
                </div>
                <p className={`text-xs leading-relaxed ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>
                  Green candles indicate bullish momentum (closing higher than opening), while red candles indicate bearish pressure. The 9-EMA (Exponential Moving Average) line helps identify short-term trend directions.
                </p>
              </div>

              <div className={`${innerBg} border rounded-xl p-5`}>
                <div className={`font-bold text-sm mb-2 flex items-center gap-2 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
                  <span>🛡️</span> Risk Management & Stop-Loss
                </div>
                <p className={`text-xs leading-relaxed ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>
                  Always protect your virtual capital by setting a Stop-Loss (SL) below your buy price. This automatically exits your trade if the market moves against you.
                </p>
              </div>

              <div className={`${innerBg} border rounded-xl p-5`}>
                <div className={`font-bold text-sm mb-2 flex items-center gap-2 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
                  <span>🎯</span> Market vs Limit Orders
                </div>
                <p className={`text-xs leading-relaxed ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>
                  Market orders execute instantly at current live market price. Limit orders wait in your Pending Orders list until the market price reaches your specified target entry price.
                </p>
              </div>

              <div className={`${innerBg} border rounded-xl p-5`}>
                <div className={`font-bold text-sm mb-2 flex items-center gap-2 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
                  <span>📊</span> Understanding RSI (14)
                </div>
                <p className={`text-xs leading-relaxed ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>
                  The Relative Strength Index measures momentum. Values above 70 suggest an asset may be overbought (potential reversal down), while values below 30 suggest oversold conditions.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Set Price Alert Modal */}
      {showAlertModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className={`border rounded-2xl max-w-md w-full p-6 shadow-2xl ${theme === 'dark' ? 'bg-[#0b1728] border-amber-500/40 text-white' : 'bg-white border-amber-500/40 text-slate-900'}`}>
            <div className="text-base font-bold mb-3 flex items-center justify-between">
              <span className="flex items-center gap-2 text-amber-500 dark:text-amber-400">
                <Bell className="w-5 h-5" /> Set Stock Price Alert
              </span>
              <button
                onClick={() => setShowAlertModal(false)}
                className={`text-xs px-2.5 py-1 rounded-lg border cursor-pointer ${theme === 'dark' ? 'bg-[#050b14] border-emerald-500/30 text-slate-300' : 'bg-slate-100 border-slate-300 text-slate-700'}`}
              >
                ✕ Close
              </button>
            </div>
            <form onSubmit={handleAddPriceAlert} className="space-y-3">
              <div>
                <label className={`text-[11px] block mb-1 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>Select Stock</label>
                <select
                  value={alertSymbol}
                  onChange={e => {
                    const sym = e.target.value;
                    setAlertSymbol(sym);
                    const st = stocks.find(s => s.symbol === sym);
                    if (st) {
                      const suggested = +(st.price * 1.02).toFixed(2);
                      setAlertTargetInput(suggested.toFixed(2));
                      setAlertCondition('ABOVE');
                    }
                  }}
                  className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${
                    theme === 'dark' ? 'border-emerald-500/30 bg-[#050b14] text-white' : 'border-emerald-500/40 bg-slate-50 text-slate-900'
                  }`}
                >
                  {stocks.map(s => (
                    <option key={s.symbol} value={s.symbol}>
                      {s.symbol} — {s.name} (${s.price.toFixed(2)})
                    </option>
                  ))}
                </select>
              </div>

              {(() => {
                const selectedAlertStock = stocks.find(s => s.symbol === alertSymbol);
                if (!selectedAlertStock) return null;
                return (
                  <div className={`px-3 py-2 rounded-xl border text-xs flex justify-between items-center ${theme === 'dark' ? 'bg-[#050b14] border-emerald-500/20' : 'bg-slate-50 border-emerald-500/30'}`}>
                    <span className={theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}>Current Live Price:</span>
                    <strong className="text-sky-500 dark:text-sky-400">${selectedAlertStock.price.toFixed(2)}</strong>
                  </div>
                );
              })()}

              <div>
                <label className={`text-[11px] block mb-1 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>Trigger Condition</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAlertCondition('ABOVE')}
                    className={`py-2 rounded-xl font-bold text-xs cursor-pointer border transition ${
                      alertCondition === 'ABOVE'
                        ? 'bg-emerald-500/20 text-emerald-500 dark:text-emerald-300 border-emerald-500'
                        : theme === 'dark' ? 'bg-[#050b14] text-slate-400 border-emerald-500/20' : 'bg-slate-100 text-slate-600 border-emerald-500/30'
                    }`}
                  >
                    ▲ Rises Above (≥)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAlertCondition('BELOW')}
                    className={`py-2 rounded-xl font-bold text-xs cursor-pointer border transition ${
                      alertCondition === 'BELOW'
                        ? 'bg-red-500/20 text-red-500 dark:text-red-300 border-red-500'
                        : theme === 'dark' ? 'bg-[#050b14] text-slate-400 border-emerald-500/20' : 'bg-slate-100 text-slate-600 border-emerald-500/30'
                    }`}
                  >
                    ▼ Drops Below (≤)
                  </button>
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className={`text-[11px] ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>Target Alert Price ($)</label>
                  <div className="flex gap-1">
                    {[-5, -1, 1, 5].map(pct => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => {
                          const st = stocks.find(s => s.symbol === alertSymbol);
                          if (!st) return;
                          const val = +(st.price * (1 + pct / 100)).toFixed(2);
                          setAlertTargetInput(val.toFixed(2));
                          setAlertCondition(pct >= 0 ? 'ABOVE' : 'BELOW');
                        }}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer border ${
                          pct >= 0
                            ? 'border-emerald-500/40 text-emerald-500 dark:text-emerald-400 hover:bg-emerald-500/15'
                            : 'border-red-500/40 text-red-500 dark:text-red-400 hover:bg-red-500/15'
                        }`}
                      >
                        {pct > 0 ? `+${pct}%` : `${pct}%`}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="number"
                  value={alertTargetInput}
                  onChange={e => handleAlertTargetChange(e.target.value)}
                  placeholder="e.g. 230.00"
                  step="0.01"
                  min="0.01"
                  className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${
                    theme === 'dark' ? 'border-amber-500/40 bg-[#050b14] text-white' : 'border-amber-500/50 bg-slate-50 text-slate-900'
                  }`}
                  required
                />
              </div>

              <button
                type="submit"
                className="w-full mt-2 py-2.5 bg-gradient-to-r from-amber-500 to-emerald-500 hover:opacity-90 font-bold text-slate-950 rounded-xl text-xs transition cursor-pointer shadow-lg"
              >
                Set Price Alert 🔔
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Company Modal */}
      {showAddCompanyModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className={`border rounded-2xl max-w-md w-full p-6 shadow-2xl ${theme === 'dark' ? 'bg-[#0b1728] border-emerald-500/30 text-white' : 'bg-white border-emerald-500/30 text-slate-900'}`}>
            <div className="text-base font-bold mb-3 flex items-center justify-between">
              <span>🏢 Add New Company / Stock</span>
              <button 
                onClick={() => setShowAddCompanyModal(false)}
                className={`text-xs px-2.5 py-1 rounded-lg border cursor-pointer ${theme === 'dark' ? 'bg-[#050b14] border-emerald-500/30 text-slate-300' : 'bg-slate-100 border-slate-300 text-slate-700'}`}
              >
                ✕ Close
              </button>
            </div>
            <form onSubmit={handleAddCompany} className="space-y-3">
              <div>
                <label className={`text-[11px] block mb-1 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>Stock Symbol (e.g., NVDA, GOOG)</label>
                <input
                  type="text"
                  value={newSymbolInput}
                  onChange={e => setNewSymbolInput(e.target.value)}
                  placeholder="e.g. NVDA"
                  className={`w-full px-3 py-2 rounded-xl border text-xs outline-none uppercase ${
                    theme === 'dark' ? 'border-emerald-500/30 bg-[#050b14] text-white' : 'border-emerald-500/40 bg-slate-50 text-slate-900'
                  }`}
                  required
                />
              </div>
              <div>
                <label className={`text-[11px] block mb-1 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>Company Name (e.g., NVIDIA Corp.)</label>
                <input
                  type="text"
                  value={newNameInput}
                  onChange={e => setNewNameInput(e.target.value)}
                  placeholder="e.g. NVIDIA Corp."
                  className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${
                    theme === 'dark' ? 'border-emerald-500/30 bg-[#050b14] text-white' : 'border-emerald-500/40 bg-slate-50 text-slate-900'
                  }`}
                  required
                />
              </div>
              <div>
                <label className={`text-[11px] block mb-1 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>Initial Price ($)</label>
                <input
                  type="number"
                  value={newPriceInput}
                  onChange={e => setNewPriceInput(e.target.value)}
                  placeholder="e.g. 140.50"
                  step="0.01"
                  min="0.1"
                  className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${
                    theme === 'dark' ? 'border-emerald-500/30 bg-[#050b14] text-white' : 'border-emerald-500/40 bg-slate-50 text-slate-900'
                  }`}
                  required
                />
              </div>
              <button
                type="submit"
                className="w-full mt-4 py-2.5 bg-gradient-to-r from-blue-600 to-emerald-600 hover:opacity-90 font-bold text-white rounded-xl text-xs transition cursor-pointer shadow-lg"
              >
                Add Company & Start Trading 🚀
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
