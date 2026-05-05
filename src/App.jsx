import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Preferences } from '@capacitor/preferences';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { App as CapacitorApp } from '@capacitor/app';
import {
  Plus, Trash2, Calendar, Tag, X, Settings, ChevronLeft, ChevronRight, ChevronDown, ChevronUp, LayoutGrid, MessageSquare, Edit3, Download, UploadCloud, PieChart, Maximize2, Minimize2, BarChart2, RotateCcw, Check, Edit2, Zap
} from 'lucide-react';

const INITIAL_CATEGORIES = [
  { id: '1', name: '餐饮', color: '#f97316' },
  { id: '2', name: '交通', color: '#3b82f6' },
  { id: '3', name: '购物', color: '#ec4899' },
  { id: '4', name: '住房', color: '#6366f1' },
];

const COLORS = [
  '#f97316', '#3b82f6', '#ec4899', '#6366f1', '#10b981', 
  '#8b5cf6', '#ef4444', '#f59e0b', '#06b6d4', '#64748b'
];

const APP_DATA_VERSION = 1;
const MAX_CAT_NAME_LEN = 10;

const isValidISODate = (dateStr) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
};

const isValidHexColor = (colorStr) => /^#[0-9a-fA-F]{6}$/.test(colorStr);

const isStrictTx = (t) => t && t.id && typeof t.id === 'string' && t.date && isValidISODate(t.date) && typeof t.amount === 'number' && t.categoryId && typeof t.categoryId === 'string';
const isStrictCat = (c) => c && c.id && typeof c.id === 'string' && c.name && typeof c.name === 'string' && c.color && isValidHexColor(c.color);

const NoteInput = ({ initialNote, onSave, setIsInputFocused }) => {
  const [val, setVal] = useState(initialNote || '');
  return (
    <input 
      type="text" 
      placeholder="点击添加备注..." 
      value={val}
      onChange={(e) => setVal(e.target.value)}
      onClick={(e) => e.stopPropagation()} 
      onFocus={() => setIsInputFocused(true)} 
      onBlur={() => { setIsInputFocused(false); onSave(val); }} 
      onKeyDown={(e) => { if (e.key === 'Enter') { onSave(val); e.target.blur(); } }} 
      className="w-full bg-slate-50 px-3 py-2.5 rounded-xl text-[13px] text-slate-600 border border-slate-200 leading-snug outline-none focus:bg-white focus:ring-2 focus:ring-indigo-400 focus:border-transparent transition-all placeholder:text-slate-300" 
    />
  );
};

const App = () => {
  const getLocalISODate = (date) => {
    const offset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offset).toISOString().split('T')[0];
  };

  const [transactions, setTransactions] = useState([]);
  const [categories, setCategories] = useState(INITIAL_CATEGORIES);
  const [deletedTransactions, setDeletedTransactions] = useState([]);
  
  const [isDataLoaded, setIsDataLoaded] = useState(false);
  const [currentDate, setCurrentDate] = useState(new Date());
  
  const [view, setView] = useState('home'); 
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  
  const [amount, setAmount] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [note, setNote] = useState('');
  const [expenseDate, setExpenseDate] = useState(getLocalISODate(new Date()));
  
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState(COLORS[0]);

  const [editingCatId, setEditingCatId] = useState(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatColor, setEditCatColor] = useState('');

  const [collapsedDays, setCollapsedDays] = useState({});
  const [expandedNotes, setExpandedNotes] = useState({});
  const [movingCatId, setMovingCatId] = useState(null);

  const [animClass, setAnimClass] = useState('opacity-100 translate-y-0 transition-all duration-300 ease-out');
  const [isAnimating, setIsAnimating] = useState(false);
  
  const amountTouchY = useRef(null);
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [showMonthPicker, setShowMonthPicker] = useState(false);
  const [pickerYear, setPickerYear] = useState(currentDate.getFullYear());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [calendarDate, setCalendarDate] = useState(new Date());

  const [isQuickInputOpen, setIsQuickInputOpen] = useState(false);
  const [quickInputText, setQuickInputText] = useState('');
  const [quickStep, setQuickStep] = useState('input'); // 'input' | 'preview'

  const fileInputRef = useRef(null);

  const animTimeoutRef1 = useRef(null);
  const animTimeoutRef2 = useRef(null);
  const animTimeoutRef3 = useRef(null);
  const moveTimeoutRef = useRef(null);

  useEffect(() => {
    return () => {
      if (animTimeoutRef1.current) clearTimeout(animTimeoutRef1.current);
      if (animTimeoutRef2.current) clearTimeout(animTimeoutRef2.current);
      if (animTimeoutRef3.current) clearTimeout(animTimeoutRef3.current);
      if (moveTimeoutRef.current) clearTimeout(moveTimeoutRef.current);
    };
  }, []);

  const appStateRef = useRef({ isAddModalOpen, isQuickInputOpen, quickStep, view, showMonthPicker, showDatePicker });
  useEffect(() => {
    appStateRef.current = { isAddModalOpen, isQuickInputOpen, quickStep, view, showMonthPicker, showDatePicker };
  }, [isAddModalOpen, isQuickInputOpen, quickStep, view, showMonthPicker, showDatePicker]);

  useEffect(() => {
    let listenerHandle;
    const setupBackButtonListener = async () => {
      listenerHandle = await CapacitorApp.addListener('backButton', () => {
        const state = appStateRef.current;
        if (state.showDatePicker) setShowDatePicker(false);
        else if (state.showMonthPicker) setShowMonthPicker(false);
        else if (state.isAddModalOpen) setIsAddModalOpen(false);
        else if (state.isQuickInputOpen) { if (state.quickStep === 'preview') setQuickStep('input'); else setIsQuickInputOpen(false); }
        else if (state.view === 'category-mgr' || state.view === 'chart' || state.view === 'trash') setView('home');
        else CapacitorApp.exitApp();
      });
    };
    setupBackButtonListener();
    return () => { if (listenerHandle) listenerHandle.remove(); };
  }, []);

  useEffect(() => {
    const loadNativeData = async () => {
      let droppedRecords = 0;

      try {
        const savedTx = await Preferences.get({ key: 'pocket_ledger_tx' });
        if (savedTx.value) {
          const raw = JSON.parse(savedTx.value);
          const valid = raw.filter(isStrictTx);
          droppedRecords += (raw.length - valid.length);
          setTransactions(valid);
        }
      } catch (e) { console.error("Load TX Error", e); }

      try {
        const savedCats = await Preferences.get({ key: 'pocket_ledger_cats' });
        if (savedCats.value) {
          const raw = JSON.parse(savedCats.value);
          const valid = raw.filter(isStrictCat);
          droppedRecords += (raw.length - valid.length);
          setCategories(valid);
          if (valid.length > 0) setSelectedCategoryId(valid[0].id);
          else setSelectedCategoryId('');
        } else {
          setCategories(INITIAL_CATEGORIES);
          setSelectedCategoryId(INITIAL_CATEGORIES[0].id);
        }
      } catch (e) { 
        console.error("Load Cats Error", e); 
        setCategories(INITIAL_CATEGORIES);
        setSelectedCategoryId(INITIAL_CATEGORIES[0].id);
      }

      try {
        const savedTrash = await Preferences.get({ key: 'pocket_ledger_trash' });
        if (savedTrash.value) {
          const raw = JSON.parse(savedTrash.value);
          const valid = raw.filter(isStrictTx);
          droppedRecords += (raw.length - valid.length);
          setDeletedTransactions(valid);
        }
      } catch (e) { console.error("Load Trash Error", e); }
      
      if (droppedRecords > 0) {
        setTimeout(() => alert(`⚠️ 数据自检完成\n\n系统在启动时自动清理了 ${droppedRecords} 条结构损坏的历史数据。`), 500);
      }

      setIsDataLoaded(true);
    };
    loadNativeData();
  }, []);

  useEffect(() => {
    const saveTx = async () => {
      if (!isDataLoaded) return;
      try { await Preferences.set({ key: 'pocket_ledger_tx', value: JSON.stringify(transactions) }); } 
      catch (e) { console.error("Save TX Error", e); }
    };
    saveTx();
  }, [transactions, isDataLoaded]);

  useEffect(() => {
    const saveCats = async () => {
      if (!isDataLoaded) return;
      try { await Preferences.set({ key: 'pocket_ledger_cats', value: JSON.stringify(categories) }); } 
      catch (e) { console.error("Save Cats Error", e); }
    };
    saveCats();
  }, [categories, isDataLoaded]);

  useEffect(() => {
    const saveTrash = async () => {
      if (!isDataLoaded) return;
      try { await Preferences.set({ key: 'pocket_ledger_trash', value: JSON.stringify(deletedTransactions) }); } 
      catch (e) { console.error("Save Trash Error", e); }
    };
    saveTrash();
  }, [deletedTransactions, isDataLoaded]);

  const getCategoryDetails = useMemo(() => {
    const catMap = {};
    categories.forEach(c => { catMap[c.id] = c; });
    return (id) => catMap[id] || { name: '失效分类', color: '#cbd5e1' }; 
  }, [categories]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter(t => {
      const [year, month] = t.date.split('-');
      return parseInt(year) === currentDate.getFullYear() && (parseInt(month) - 1) === currentDate.getMonth();
    }).sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return Number(b.id) - Number(a.id);
    });
  }, [transactions, currentDate]);

  const groupedTransactions = useMemo(() => {
    const groups = {};
    filteredTransactions.forEach(t => {
      const dateStr = t.date;
      if (!groups[dateStr]) groups[dateStr] = { items: [], total: 0 };
      groups[dateStr].items.push(t);
      groups[dateStr].total += t.amount;
    });
    return groups;
  }, [filteredTransactions]);

  const monthTotal = useMemo(() => filteredTransactions.reduce((sum, t) => sum + t.amount, 0), [filteredTransactions]);

  const categoryTotals = useMemo(() => {
    const totals = {};
    filteredTransactions.forEach(t => {
      if (!totals[t.categoryId]) {
        const cat = getCategoryDetails(t.categoryId);
        totals[t.categoryId] = { name: cat.name, color: cat.color, amount: 0 };
      }
      totals[t.categoryId].amount += t.amount;
    });
    return Object.values(totals).sort((a, b) => b.amount - a.amount);
  }, [filteredTransactions, getCategoryDetails]);

  const yearlyData = useMemo(() => {
    const year = currentDate.getFullYear();
    const months = Array(12).fill(0);
    transactions.forEach(t => {
      const [y, m] = t.date.split('-');
      if (parseInt(y) === year) {
        months[parseInt(m) - 1] += t.amount;
      }
    });
    return months;
  }, [transactions, currentDate]);

  const maxYearlyAmount = useMemo(() => Math.max(...yearlyData, 1), [yearlyData]);

  const quickParsed = useMemo(() => {
    const text = quickInputText.trim();
    if (!text) return [];

    const datePattern = /^(\d{1,2})[./](\d{1,2})$/;
    const results = [];

    // Each line is an independent group, optionally prefixed with a date
    const lines = text.split(/\n/).map(l => l.trim()).filter(Boolean);

    for (const line of lines) {
      const segments = line.split(/[，,]/).map(s => s.trim()).filter(Boolean);
      if (segments.length === 0) continue;

      let lineDate = getLocalISODate(new Date());
      const firstTokens = segments[0].split(/\s+/).filter(Boolean);
      let firstEntryStr = segments[0];

      if (firstTokens.length > 0) {
        const dm = firstTokens[0].match(datePattern);
        if (dm) {
          const mo = parseInt(dm[1]), dy = parseInt(dm[2]);
          if (mo >= 1 && mo <= 12 && dy >= 1 && dy <= 31) {
            lineDate = `${currentDate.getFullYear()}-${String(mo).padStart(2, '0')}-${String(dy).padStart(2, '0')}`;
            firstEntryStr = firstTokens.slice(1).join(' ');
          }
        }
      }

      const entryStrings = [firstEntryStr, ...segments.slice(1)];

      for (const entry of entryStrings) {
        const tokens = entry.trim().split(/\s+/).filter(Boolean);
        if (tokens.length === 0) continue;

        let amountIdx = -1;
        for (let i = tokens.length - 1; i >= 0; i--) {
          if (/^\d+(\.\d{0,2})?$/.test(tokens[i])) { amountIdx = i; break; }
        }

        const amount = amountIdx >= 0 ? parseFloat(parseFloat(tokens[amountIdx]).toFixed(2)) : null;
        const catTokens = amountIdx >= 0 ? tokens.filter((_, i) => i !== amountIdx) : tokens;
        const catStr = catTokens.join('');

        let matchedCat = null;
        for (const cat of categories) {
          if (catStr.includes(cat.name) || cat.name.includes(catStr) ||
              catTokens.some(t => cat.name.includes(t) || t.includes(cat.name))) {
            matchedCat = cat; break;
          }
        }

        results.push({
          date: lineDate,
          categoryId: matchedCat?.id ?? null,
          catName: matchedCat?.name ?? catStr,
          catColor: matchedCat?.color ?? null,
          amount,
          valid: !!matchedCat && amount !== null && amount > 0 && amount <= 99999999.99,
        });
      }
    }

    return results;
  }, [quickInputText, categories, currentDate]);

  const handleQuickSubmit = () => {
    const validItems = quickParsed.filter(item => item.valid);
    if (validItems.length === 0) return;

    const baseId = Date.now();
    const newTxs = validItems.map((item, i) => ({
      id: (baseId + i).toString(),
      amount: item.amount,
      categoryId: item.categoryId,
      note: '',
      date: item.date,
    }));

    setTransactions(prev => [...newTxs, ...prev]);
    const [y, m, d] = newTxs[0].date.split('-');
    setCurrentDate(new Date(parseInt(y), parseInt(m) - 1, parseInt(d)));
    setQuickInputText('');
    setIsQuickInputOpen(false);
  };

  const isAllCollapsed = useMemo(() => {
    const dates = Object.keys(groupedTransactions);
    if (dates.length === 0) return true;
    return dates.every(date => collapsedDays[date]);
  }, [groupedTransactions, collapsedDays]);

  const toggleAllDays = () => {
    if (isAllCollapsed) setCollapsedDays({});
    else {
      const all = {};
      Object.keys(groupedTransactions).forEach(d => all[d] = true);
      setCollapsedDays(all);
    }
  };

  const handleAddTransaction = (e) => {
    e.preventDefault();
    let parsedAmount = parseFloat(amount);
    
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      alert("请输入一笔有效的金额哦");
      return;
    }
    if (parsedAmount > 99999999.99) {
      alert("单笔金额过大，请分批记录");
      return;
    }
    parsedAmount = parseFloat(parsedAmount.toFixed(2));

    if (!selectedCategoryId || !categories.some(c => c.id === selectedCategoryId)) {
      alert("请先选择一个所属分类～");
      return;
    }

    const newTx = {
      id: Date.now().toString(), 
      amount: parsedAmount, 
      categoryId: selectedCategoryId, 
      note: note.trim(), 
      date: expenseDate,
    };

    setTransactions(prev => [newTx, ...prev]);
    setAmount(''); setNote(''); setIsAddModalOpen(false);

    const [year, month, day] = expenseDate.split('-');
    setCurrentDate(new Date(parseInt(year), parseInt(month) - 1, parseInt(day)));
  };

  const softDeleteTransaction = (id) => {
    setTransactions(prevTx => {
      const txToDelete = prevTx.find(t => t.id === id);
      if (txToDelete) setDeletedTransactions(prevTrash => [txToDelete, ...prevTrash]);
      return prevTx.filter(t => t.id !== id);
    });
  };

  const restoreTransaction = (id) => {
    setDeletedTransactions(prevTrash => {
      const txToRestore = prevTrash.find(t => t.id === id);
      if (txToRestore) setTransactions(prevTx => [txToRestore, ...prevTx]);
      return prevTrash.filter(t => t.id !== id);
    });
  };

  const hardDeleteTransaction = (id) => setDeletedTransactions(prev => prev.filter(t => t.id !== id));

  const emptyTrash = () => {
    if (window.confirm('清空后数据将无法找回，确认要清空回收站吗？')) setDeletedTransactions([]);
  };

  const updateNote = (id, newNoteText) => setTransactions(prev => prev.map(t => t.id === id ? { ...t, note: newNoteText.trim() } : t));

  const addCategory = () => {
    const trimmedName = newCatName.trim();
    if (!trimmedName) return;
    
    if (trimmedName.length > MAX_CAT_NAME_LEN) {
      alert(`分类名称太长啦，请控制在 ${MAX_CAT_NAME_LEN} 个字符以内哦`);
      return;
    }
    
    if (categories.some(c => c.name.toLowerCase() === trimmedName.toLowerCase())) {
      alert("已经有同名的分类啦，换个名字吧");
      return;
    }

    setCategories(prev => [...prev, { id: Date.now().toString(), name: trimmedName, color: newCatColor }]);
    setNewCatName('');
  };

  const deleteCategory = (id) => {
    const isUsedInTx = transactions.some(t => t.categoryId === id);
    const isUsedInTrash = deletedTransactions.some(t => t.categoryId === id);
    
    if (isUsedInTx || isUsedInTrash) {
      alert("该分类下还有关联的账单数据。\n请先删除相关账单或清空回收站后再试。");
      return;
    }
    const newCats = categories.filter(c => c.id !== id);
    setCategories(newCats);
    if (selectedCategoryId === id) setSelectedCategoryId(newCats.length > 0 ? newCats[0].id : '');
  };

  const moveCategory = (index, direction) => {
    if ((direction === -1 && index === 0) || (direction === 1 && index === categories.length - 1)) return;
    const newCategories = [...categories];
    const temp = newCategories[index];
    newCategories[index] = newCategories[index + direction];
    newCategories[index + direction] = temp;
    setCategories(newCategories);
    setMovingCatId(temp.id);
    
    if (moveTimeoutRef.current) clearTimeout(moveTimeoutRef.current);
    moveTimeoutRef.current = setTimeout(() => setMovingCatId(null), 300);
  };

  const startEditCategory = (cat) => {
    setEditingCatId(cat.id);
    setEditCatName(cat.name);
    setEditCatColor(cat.color);
  };

  const saveEditCategory = () => {
    const trimmedName = editCatName.trim();
    if (!trimmedName) return;
    
    if (trimmedName.length > MAX_CAT_NAME_LEN) {
      alert(`分类名称太长啦，请控制在 ${MAX_CAT_NAME_LEN} 个字符以内哦`);
      return;
    }

    if (categories.some(c => c.name.toLowerCase() === trimmedName.toLowerCase() && c.id !== editingCatId)) {
      alert("这个分类名称已经被使用了哦");
      return;
    }
    setCategories(prev => prev.map(c => c.id === editingCatId ? { ...c, name: trimmedName, color: editCatColor } : c));
    setEditingCatId(null);
  };

  const navigateMonth = (targetDate) => {
    if (isAnimating) return;
    if (targetDate.getFullYear() === currentDate.getFullYear() && targetDate.getMonth() === currentDate.getMonth()) return;
    
    setIsAnimating(true);
    
    if (animTimeoutRef1.current) clearTimeout(animTimeoutRef1.current);
    if (animTimeoutRef2.current) clearTimeout(animTimeoutRef2.current);
    if (animTimeoutRef3.current) clearTimeout(animTimeoutRef3.current);

    const isTargetFuture = targetDate.getTime() > currentDate.getTime();
    setAnimClass(`opacity-0 ${isTargetFuture ? '-translate-y-8' : 'translate-y-8'} transition-all duration-200 ease-in`);
    
    animTimeoutRef1.current = setTimeout(() => {
      setCurrentDate(targetDate);
      setAnimClass(`opacity-0 ${isTargetFuture ? 'translate-y-8' : '-translate-y-8'}`);
      animTimeoutRef2.current = setTimeout(() => {
        setAnimClass('opacity-100 translate-y-0 transition-all duration-300 ease-out');
        animTimeoutRef3.current = setTimeout(() => setIsAnimating(false), 300);
      }, 50);
    }, 200);
  };

  const changeMonth = (offset) => navigateMonth(new Date(currentDate.getFullYear(), currentDate.getMonth() + offset, 1));
  
  const isCurrentMonth = useMemo(() => currentDate.getFullYear() === new Date().getFullYear() && currentDate.getMonth() === new Date().getMonth(), [currentDate]);
  
  const toggleDay = (date) => setCollapsedDays(prev => ({ ...prev, [date]: !prev[date] }));
  const toggleNote = (id) => setExpandedNotes(prev => ({ ...prev, [id]: !prev[id] }));

  const handleOpenAddModal = () => {
    if (categories.length === 0) {
      alert('您还没有设置任何分类，请先添加一个分类吧～');
      setView('category-mgr');
      return;
    }

    const now = new Date();
    if (now.getFullYear() === currentDate.getFullYear() && now.getMonth() === currentDate.getMonth()) {
      setExpenseDate(getLocalISODate(now));
    } else {
      setExpenseDate(`${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-01`);
    }
    
    if ((!selectedCategoryId || !categories.some(c => c.id === selectedCategoryId))) {
      setSelectedCategoryId(categories[0].id);
    }
    setIsAddModalOpen(true);
  };

  const handleAmountTouchStart = (e) => { amountTouchY.current = e.touches[0].clientY; };
  const handleAmountTouchEnd = (e) => {
    if (amountTouchY.current === null) return;
    const diff = amountTouchY.current - e.changedTouches[0].clientY;
    if (Math.abs(diff) > 30) diff > 0 ? changeMonth(1) : changeMonth(-1);
    amountTouchY.current = null;
  };

  const exportData = async () => {
    try {
      const data = { version: APP_DATA_VERSION, transactions, categories, deletedTransactions };
      const fileName = `pocket_ledger_backup_${new Date().toISOString().split('T')[0].replace(/-/g, '')}.json`;
      await Filesystem.writeFile({ path: fileName, data: JSON.stringify(data), directory: Directory.Documents, encoding: Encoding.UTF8 });
      alert(`✅ 备份成功！\n文件已存入手机【文档 (Documents)】文件夹\n文件名：${fileName}`);
    } catch (err) {
      alert(`❌ 导出失败\n错误信息：${err.message}`);
    }
  };

  const importData = (event) => {
    const file = event.target.files[0];
    if (!file) return;
    
    if (!window.confirm('导入备份将覆盖当前的所有数据，且操作不可恢复。确定要继续吗？')) {
      event.target.value = ''; 
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target.result);

        if (data.version !== APP_DATA_VERSION) {
          alert('恢复失败：无法识别该备份文件的格式，或版本不匹配。');
          return;
        }

        const importedTx = Array.isArray(data.transactions) ? data.transactions : [];
        const importedCats = Array.isArray(data.categories) ? data.categories : [];
        const importedTrash = Array.isArray(data.deletedTransactions) ? data.deletedTransactions : [];

        const validTx = importedTx.filter(isStrictTx);
        const validCats = importedCats.filter(isStrictCat);
        const validTrash = importedTrash.filter(isStrictTx);

        setTransactions(validTx);
        setCategories(validCats);
        setDeletedTransactions(validTrash);
        
        if (validCats.length > 0 && !validCats.some(c => c.id === selectedCategoryId)) {
          setSelectedCategoryId(validCats[0].id);
        } else if (validCats.length === 0) {
          setSelectedCategoryId('');
        }

        const droppedTx = importedTx.length - validTx.length;
        const droppedCats = importedCats.length - validCats.length;
        const droppedTrash = importedTrash.length - validTrash.length;
        const totalDropped = droppedTx + droppedCats + droppedTrash;

        if (totalDropped > 0) {
          alert(`🎉 备份恢复成功！\n\n⚠️ 自动跳过了 ${totalDropped} 条结构损坏的无效数据。`);
        } else {
          alert('🎉 备份数据完整恢复成功！'); 
        }

        setView('home');
      } catch (err) { 
        alert('恢复失败：无法解析该备份文件。'); 
      }
    };
    reader.readAsText(file);
    event.target.value = ''; 
  };

  const Header = () => {
    return (
      <div className="bg-slate-900 text-white pt-10 pb-6 px-6 rounded-b-[2.5rem] shadow-2xl relative overflow-hidden shrink-0 z-20 transition-all duration-300">
        <div className="absolute right-6 top-10 flex flex-col gap-3.5 z-30">
          {view === 'category-mgr' || view === 'chart' ? (
            <button onClick={() => setView('home')} className="p-2.5 bg-white/10 rounded-full active:scale-95 transition-transform shadow-inner text-white">
              <X size={18} />
            </button>
          ) : (
            <>
              <button onClick={() => setView('category-mgr')} className="p-2.5 bg-white/10 rounded-full active:scale-95 transition-transform shadow-inner text-white">
                <Settings size={18} />
              </button>
              <button onClick={() => setView('trash')} className="p-2.5 bg-white/10 rounded-full active:scale-95 transition-transform shadow-inner text-white relative">
                <Trash2 size={18} className={`transition-colors ${deletedTransactions.length > 0 ? "text-rose-400" : "text-white/60"}`} />
                {deletedTransactions.length > 0 && (
                  <span className="absolute -top-1 -right-1 bg-rose-500 text-white text-[9px] font-black w-[18px] h-[18px] rounded-full flex items-center justify-center border-2 border-slate-900 shadow-sm animate-in zoom-in">
                    {deletedTransactions.length}
                  </span>
                )}
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 relative z-10 mb-5 min-h-[38px]">
          <button 
            onClick={() => { setPickerYear(currentDate.getFullYear()); setShowMonthPicker(true); }}
            className="flex items-center gap-1.5 bg-white/10 hover:bg-white/20 px-3.5 py-2 rounded-full backdrop-blur-md transition-colors shadow-inner active:scale-95"
          >
            <Calendar size={14} className="text-indigo-300"/>
            <span className="font-bold text-sm tracking-wider">
              {currentDate.getFullYear()}年 {currentDate.getMonth() + 1}月
            </span>
          </button>

          {!isCurrentMonth && (
            <button onClick={() => navigateMonth(new Date())} className="bg-white/10 hover:bg-white/20 text-white px-3 py-2 rounded-full text-xs font-bold animate-in fade-in zoom-in duration-300 active:scale-95 transition-all shadow-inner">
              回本月
            </button>
          )}
        </div>
        
        <div 
          className="relative z-10 text-center mt-2 py-4 -my-4"
          onTouchStart={handleAmountTouchStart}
          onTouchEnd={handleAmountTouchEnd}
        >
          <div className="inline-block px-8 pointer-events-none">
            <p className="text-slate-400 text-[13px] font-bold mb-1 tracking-wider uppercase">{currentDate.getMonth() + 1}月支出</p>
            <h2 className="text-5xl font-black tracking-tight">
              <span className="text-2xl mr-1 font-normal text-slate-500">¥</span>{monthTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </h2>
          </div>
        </div>

        {view === 'home' && (
          <div className="flex justify-between items-center mt-5 relative z-10 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <button 
              onClick={() => setView('chart')}
              className="bg-white/10 text-white/90 text-[11px] font-bold px-3.5 py-2 rounded-full flex items-center gap-1.5 active:bg-white/20 transition-colors shadow-inner backdrop-blur-md"
            >
              <PieChart size={13}/> 图表分析
            </button>
            
            {Object.keys(groupedTransactions).length > 0 && (
              <button 
                onClick={toggleAllDays}
                className="bg-white/10 text-white/90 text-[11px] font-bold px-3.5 py-2 rounded-full flex items-center gap-1.5 active:bg-white/20 transition-colors shadow-inner backdrop-blur-md"
              >
                {isAllCollapsed ? <><Maximize2 size={13}/> 展开全部</> : <><Minimize2 size={13}/> 收起全部</>}
              </button>
            )}
          </div>
        )}
        <div className="absolute -right-10 -bottom-10 w-40 h-40 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none"></div>
      </div>
    );
  };

  const daysInMonth = new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1, 0).getDate();
  const firstDay = new Date(calendarDate.getFullYear(), calendarDate.getMonth(), 1).getDay();
  const calendarDays = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  const calendarBlanks = Array.from({ length: firstDay }, (_, i) => i);
  const isSameDate = (d1, d2) => d1.getFullYear() === d2.getFullYear() && d1.getMonth() === d2.getMonth() && d1.getDate() === d2.getDate();

  if (!isDataLoaded) return <div className="bg-slate-800 min-h-screen"></div>;

  return (
    <div className="bg-slate-800 min-h-screen sm:py-8 flex items-center justify-center font-sans selection:bg-indigo-200">
      <div className="w-full h-[100dvh] sm:h-[844px] sm:max-w-[390px] bg-slate-50 text-slate-900 relative sm:rounded-[3rem] sm:border-[8px] sm:border-slate-900 shadow-2xl overflow-hidden flex flex-col">
        
        {view === 'trash' ? (
          <div className="flex-1 bg-white flex flex-col h-full w-full animate-in fade-in zoom-in-95 duration-200 z-50">
            <div className="flex justify-between items-center px-6 pt-14 pb-4 sm:pt-8 border-b border-slate-100 shrink-0">
              <h3 className="font-bold text-slate-800 flex items-center gap-2 text-lg">
                <Trash2 size={20} className="text-slate-800"/> 回收站
              </h3>
              <div className="flex items-center gap-3">
                {deletedTransactions.length > 0 && (
                  <button onClick={emptyTrash} className="text-[12px] font-bold text-rose-500 bg-rose-50 px-3 py-1.5 rounded-full active:scale-95 transition-all">清空</button>
                )}
                <button onClick={() => setView('home')} className="p-2 bg-slate-50 text-slate-500 rounded-full hover:bg-slate-100 active:scale-95 transition-all">
                  <X size={18} />
                </button>
              </div>
            </div>
            
            <div className="flex-1 overflow-y-auto p-6 bg-white">
              {deletedTransactions.length === 0 ? (
                <div className="py-20 flex flex-col items-center justify-center text-slate-300">
                  <Trash2 size={48} strokeWidth={1} className="mb-3 opacity-50" />
                  <p className="text-sm font-bold">回收站空空如也</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {deletedTransactions.map(t => {
                    const catInfo = getCategoryDetails(t.categoryId);
                    return (
                      <div key={t.id} className="bg-slate-50 p-4 rounded-2xl flex items-center justify-between border border-slate-100">
                         <div className="flex items-center gap-3">
                           <div className="w-10 h-10 rounded-[0.8rem] flex items-center justify-center text-white shrink-0 opacity-40 grayscale" style={{ backgroundColor: catInfo.color }}><Tag size={16} /></div>
                           <div>
                             <p className="font-bold text-slate-500 text-[14px]">{catInfo.name} <span className="text-slate-400 font-normal text-[11px] ml-1">{t.date}</span></p>
                             <p className="font-black text-slate-400 text-[14px]">¥{t.amount.toFixed(2)}</p>
                           </div>
                         </div>
                         <div className="flex items-center gap-2">
                           <button onClick={() => restoreTransaction(t.id)} className="p-2 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 rounded-xl active:scale-95 transition-all"><RotateCcw size={16}/></button>
                           <button onClick={() => hardDeleteTransaction(t.id)} className="p-2 bg-rose-50 text-rose-600 hover:bg-rose-100 rounded-xl active:scale-95 transition-all"><Trash2 size={16}/></button>
                         </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
            <Header />

            <div className="flex-1 overflow-y-auto overflow-x-hidden scrollbar-hide pb-32 relative z-0">
              <main className="px-5 pt-6">
                {view === 'home' ? (
                  <div className={`space-y-6 ${animClass}`}>

                    {Object.keys(groupedTransactions).length === 0 ? (
                      <div className="bg-white rounded-3xl p-10 text-center shadow-sm border border-slate-100 mt-4 h-[40vh] flex flex-col items-center justify-center">
                        <div className="bg-slate-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4"><Calendar className="text-slate-300" /></div>
                        <p className="text-slate-400 text-sm">本月还没有任何支出记录</p>
                      </div>
                    ) : (
                      Object.entries(groupedTransactions).map(([date, group]) => (
                        <div key={date} className="space-y-3">
                          <div className="flex justify-between items-center px-2 cursor-pointer select-none py-1 group" onClick={() => toggleDay(date)}>
                            <div className="flex items-center gap-1.5"><h4 className="text-sm font-bold text-slate-400">{date.split('-').slice(1).join('月')}日</h4>{collapsedDays[date] ? <ChevronRight size={14} className="text-slate-400" /> : <ChevronDown size={14} className="text-slate-400" />}</div>
                            <span className="text-xs font-bold text-slate-300">当日共 ¥{group.total.toFixed(2)}</span>
                          </div>
                          {!collapsedDays[date] && (
                            <div className="space-y-2 animate-in fade-in slide-in-from-top-2 duration-200">
                              {group.items.map(t => {
                                const catInfo = getCategoryDetails(t.categoryId);
                                return (
                                  <div key={t.id} className="bg-white p-4 rounded-2xl shadow-sm flex flex-col gap-2 group transition-all cursor-pointer hover:bg-slate-50" onClick={() => toggleNote(t.id)}>
                                    <div className="flex items-center gap-3">
                                      <div className="w-10 h-10 rounded-[0.8rem] flex items-center justify-center text-white shrink-0" style={{ backgroundColor: catInfo.color }}><Tag size={16} /></div>
                                      <div className="flex-1 min-w-0 flex items-center gap-2">
                                        <p className="font-bold text-slate-800 text-[15px]">{catInfo.name}</p>
                                        <div className={`flex items-center justify-center w-[22px] h-[22px] rounded-md transition-colors ${t.note ? 'bg-indigo-100 text-indigo-600' : 'bg-transparent text-slate-200 group-hover:bg-slate-100 group-hover:text-slate-400'}`}>
                                          {t.note ? <MessageSquare size={12} /> : <Edit3 size={12} />}
                                        </div>
                                      </div>
                                      <div className="text-right flex items-center gap-2">
                                        <p className="font-black text-slate-700 text-[15px]">-¥{t.amount.toFixed(2)}</p>
                                        <button onClick={(e) => { e.stopPropagation(); softDeleteTransaction(t.id); }} className="text-slate-200 hover:text-rose-500 transition-colors p-1"><Trash2 size={16} /></button>
                                      </div>
                                    </div>
                                    {expandedNotes[t.id] && (
                                      <div className="pl-[3.25rem] pr-2 pb-1 pt-1 animate-in fade-in slide-in-from-top-1 duration-200">
                                        <NoteInput 
                                          initialNote={t.note} 
                                          onSave={(val) => updateNote(t.id, val)}
                                          setIsInputFocused={setIsInputFocused}
                                        />
                                      </div>
                                    )}
                                  </div>
                                )
                              })}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                ) : view === 'chart' ? (
                  <div className={`space-y-6 ${animClass}`}>
                    
                    <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100 relative overflow-hidden">
                      <h3 className="font-bold text-slate-800 mb-6 flex items-center gap-2 text-sm relative z-10"><PieChart size={18} /> 支出分布</h3>
                      {monthTotal === 0 ? (
                        <div className="py-12 flex flex-col items-center justify-center text-slate-300">
                          <PieChart size={48} strokeWidth={1} className="mb-3" />
                          <p className="text-sm font-bold">本月暂无记账数据</p>
                        </div>
                      ) : (
                        <>
                          <div className="flex justify-center mb-8 relative z-10">
                            <svg viewBox="0 0 36 36" className="w-48 h-48 transform -rotate-90 filter drop-shadow-md">
                              <circle cx="18" cy="18" r="15.9155" fill="transparent" stroke="#f8fafc" strokeWidth="4" />
                              {(() => {
                                let cumulativePercent = 0;
                                return categoryTotals.map((slice, i) => {
                                  const percent = (slice.amount / monthTotal) * 100;
                                  const offset = -cumulativePercent;
                                  cumulativePercent += percent;
                                  return (
                                    <circle
                                      key={i}
                                      cx="18" cy="18" r="15.9155"
                                      fill="transparent"
                                      stroke={slice.color}
                                      strokeWidth="4"
                                      strokeDasharray={`${percent} ${100 - percent}`}
                                      strokeDashoffset={offset}
                                      className="transition-all duration-1000 ease-out animate-in zoom-in"
                                    />
                                  );
                                });
                              })()}
                            </svg>
                            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                               <span className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mb-0.5">当月总支出</span>
                               <span className="text-xl font-black text-slate-800">¥{monthTotal.toLocaleString()}</span>
                            </div>
                          </div>

                          <div className="space-y-2.5 relative z-10">
                            {categoryTotals.map(slice => (
                              <div key={slice.name} className="flex items-center justify-between bg-slate-50 p-3.5 rounded-2xl active:scale-[0.98] transition-transform">
                                <div className="flex items-center gap-3">
                                  <div className="w-3.5 h-3.5 rounded-full shadow-inner" style={{ backgroundColor: slice.color }}></div>
                                  <span className="font-bold text-slate-700 text-[14px]">{slice.name}</span>
                                </div>
                                <div className="text-right">
                                  <div className="font-black text-slate-800 text-[15px]">¥{slice.amount.toFixed(2)}</div>
                                  <div className="text-[11px] text-slate-400 font-bold mt-0.5">{((slice.amount / monthTotal) * 100).toFixed(1)}%</div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </>
                      )}
                      <div className="absolute -right-16 -top-16 w-40 h-40 bg-indigo-50 rounded-full blur-3xl opacity-60"></div>
                    </div>

                    <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100 relative overflow-hidden">
                      <h3 className="font-bold text-slate-800 mb-8 flex items-center gap-2 text-sm relative z-10">
                        <BarChart2 size={18} /> 全年消费趋势 ({currentDate.getFullYear()})
                      </h3>
                      
                      <div className="flex items-end justify-between h-32 gap-1 sm:gap-1.5 relative z-10 mt-4">
                        {yearlyData.map((amount, idx) => {
                          const height = amount === 0 ? '4px' : `${(amount / maxYearlyAmount) * 100}%`;
                          const isCurrentMonth = idx === currentDate.getMonth();
                          
                          return (
                            <div key={idx} className="flex flex-col items-center flex-1 gap-2 h-full justify-end">
                              <div className="w-full flex justify-center h-full items-end group relative">
                                <div className="absolute -top-6 bg-slate-800 text-white text-[9px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-20 whitespace-nowrap shadow-lg">
                                  ¥{amount.toFixed(0)}
                                </div>
                                <div 
                                  className={`w-full max-w-[14px] rounded-t-[4px] transition-all duration-1000 animate-in slide-in-from-bottom ${
                                    isCurrentMonth 
                                      ? 'bg-indigo-500 shadow-[0_0_10px_rgba(99,102,241,0.5)]' 
                                      : amount === 0 ? 'bg-slate-100' : 'bg-indigo-100 group-hover:bg-indigo-200'
                                  }`}
                                  style={{ height }}
                                ></div>
                              </div>
                              <span className={`text-[9px] font-bold whitespace-nowrap tracking-tighter ${isCurrentMonth ? 'text-indigo-600' : 'text-slate-400'}`}>{idx + 1}月</span>
                            </div>
                          )
                        })}
                      </div>
                    </div>

                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100">
                      <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2 text-sm"><LayoutGrid size={18} /> 分类管理</h3>
                      <div className="space-y-3 mb-8">
                        
                        {categories.map((cat, index) => (
                          <div key={cat.id}>
                            {editingCatId === cat.id ? (
                              <div className="bg-indigo-50 p-4 rounded-2xl flex flex-col gap-3 shadow-inner border border-indigo-100 animate-in fade-in zoom-in-95 duration-200">
                                <div className="flex gap-2 items-center">
                                  <input type="text" value={editCatName} onChange={(e) => setEditCatName(e.target.value)} className="flex-1 min-w-0 bg-white border-none rounded-xl px-4 py-2.5 text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-400" autoFocus />
                                  <button onClick={saveEditCategory} className="p-2 bg-indigo-600 text-white rounded-xl font-bold text-sm shadow-md active:scale-95 transition-transform"><Check size={16} /></button>
                                  <button onClick={() => setEditingCatId(null)} className="p-2 bg-white text-slate-400 rounded-xl hover:text-slate-600 active:scale-95 transition-all"><X size={16} /></button>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                  {COLORS.map(c => <button key={c} onClick={() => setEditCatColor(c)} className={`w-7 h-7 rounded-full border-2 transition-all ${editCatColor === c ? 'border-indigo-600 scale-110 shadow-sm' : 'border-transparent opacity-80'}`} style={{ backgroundColor: c }} />)}
                                </div>
                              </div>
                            ) : (
                              <div className={`flex justify-between items-center p-3 rounded-2xl transition-all duration-300 relative ${movingCatId === cat.id ? 'bg-white shadow-[0_8px_30px_rgb(0,0,0,0.12)] scale-[1.02] z-10 border border-indigo-100' : 'bg-slate-50 border border-transparent'}`}>
                                <div className="flex items-center gap-3"><div className="w-4 h-4 rounded-full" style={{ backgroundColor: cat.color }}></div><span className="font-bold text-slate-700 text-sm">{cat.name}</span></div>
                                <div className="flex items-center gap-1">
                                  <button onClick={() => startEditCategory(cat)} className="p-1.5 rounded-xl text-slate-300 hover:text-indigo-500 hover:bg-indigo-50 transition-colors"><Edit2 size={15} /></button>
                                  <div className="w-[1px] h-4 bg-slate-200 mx-0.5"></div>
                                  <button onClick={() => moveCategory(index, -1)} disabled={index === 0} className={`p-1.5 rounded-xl transition-colors ${index === 0 ? 'text-slate-200' : 'text-slate-400 hover:bg-slate-200 hover:text-slate-700'}`}><ChevronUp size={16} /></button>
                                  <button onClick={() => moveCategory(index, 1)} disabled={index === categories.length - 1} className={`p-1.5 rounded-xl transition-colors ${index === categories.length - 1 ? 'text-slate-200' : 'text-slate-400 hover:bg-slate-200 hover:text-slate-700'}`}><ChevronDown size={16} /></button>
                                  <div className="w-[1px] h-4 bg-slate-200 mx-0.5"></div>
                                  <button onClick={() => deleteCategory(cat.id)} className="text-slate-300 hover:text-rose-500 hover:bg-rose-50 p-1.5 rounded-xl transition-colors"><Trash2 size={16} /></button>
                                </div>
                              </div>
                            )}
                          </div>
                        ))}

                      </div>
                      <div className="border-t border-slate-100 pt-6">
                        <p className="text-xs font-bold text-slate-400 mb-4 uppercase">新增分类</p>
                        <div className="flex gap-2 mb-4">
                          <input type="text" placeholder="分类名称" value={newCatName} onChange={(e) => setNewCatName(e.target.value)} className="flex-1 bg-slate-50 border-none rounded-2xl px-4 py-3 text-sm focus:ring-2 focus:ring-indigo-500 outline-none" />
                          <button onClick={addCategory} className="bg-indigo-600 text-white px-5 rounded-2xl font-bold text-sm active:scale-95 transition-transform">添加</button>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {COLORS.map(c => <button key={c} onClick={() => setNewCatColor(c)} className={`w-8 h-8 rounded-full border-[3px] transition-all ${newCatColor === c ? 'border-indigo-600' : 'border-transparent'}`} style={{ backgroundColor: c }} />)}
                        </div>
                      </div>
                      
                      <div className="border-t border-slate-100 pt-6 mt-6">
                        <p className="text-xs font-bold text-slate-400 mb-4 uppercase flex items-center gap-2">数据备份 (v{APP_DATA_VERSION})</p>
                        <div className="flex gap-3">
                          <button onClick={exportData} className="flex-1 bg-indigo-50 text-indigo-600 py-3 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 active:scale-95 transition-transform hover:bg-indigo-100">
                            <Download size={16} /> 导出备份
                          </button>
                          <button onClick={() => fileInputRef.current.click()} className="flex-1 bg-emerald-50 text-emerald-600 py-3 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 active:scale-95 transition-transform hover:bg-emerald-100">
                            <UploadCloud size={16} /> 恢复数据
                          </button>
                          <input type="file" accept=".json" ref={fileInputRef} onChange={importData} className="hidden" />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </main>
            </div>
          </>
        )}

        {view === 'home' && !isInputFocused && (
          <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex items-center gap-3 z-30">
            <button onClick={handleOpenAddModal} className="bg-slate-900 text-white h-[60px] w-[140px] rounded-full flex items-center justify-center gap-2 shadow-[0_10px_40px_-10px_rgba(15,23,42,0.8)] active:scale-95 transition-transform">
              <Plus size={20} strokeWidth={3} />
              <span className="font-bold text-sm">记一笔</span>
            </button>
            <button
              onClick={() => { setQuickInputText(''); setQuickStep('input'); setIsQuickInputOpen(true); }}
              className="bg-indigo-600 text-white h-[60px] w-[60px] rounded-full flex items-center justify-center shadow-[0_10px_40px_-10px_rgba(99,102,241,0.8)] active:scale-95 transition-transform"
            >
              <Zap size={22} strokeWidth={2.5} />
            </button>
          </div>
        )}

        {isAddModalOpen && (
          <div className="absolute inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-sm">
            <div className="bg-white w-full rounded-t-[2rem] overflow-hidden animate-in slide-in-from-bottom duration-300 max-h-[90%] flex flex-col">
              <div className="p-7 overflow-y-auto scrollbar-hide">
                <div className="flex justify-between items-center mb-6">
                  <h3 className="text-xl font-black">记录支出</h3>
                  <div className="flex items-center gap-2">
                    <button 
                      type="button"
                      onClick={() => { const [y, m, d] = expenseDate.split('-'); setCalendarDate(new Date(y, m - 1, 1)); setShowDatePicker(true); }}
                      className="bg-slate-50 hover:bg-slate-100 border-none rounded-xl px-3 py-2 text-[13px] font-bold text-slate-700 transition-colors flex items-center gap-1.5"
                    >
                      <Calendar size={14} className="text-slate-400"/>
                      {expenseDate.split('-').slice(1).join('/')}
                    </button>
                    <button onClick={() => setIsAddModalOpen(false)} className="bg-slate-50 text-slate-400 hover:bg-slate-100 rounded-xl p-2 transition-colors"><X size={18} /></button>
                  </div>
                </div>
                <form onSubmit={handleAddTransaction} className="space-y-7">
                  <div>
                    <label className="text-[11px] font-bold text-slate-400 mb-2 block uppercase tracking-widest">金额 & 备注</label>
                    <div className="flex items-end gap-3 border-b-2 border-slate-100 pb-2 focus-within:border-indigo-600 transition-colors">
                      <div className="relative flex-1 flex items-center">
                        <span className="text-3xl font-bold text-slate-300 mr-2">¥</span>
                        <input type="number" inputMode="decimal" step="0.01" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full text-4xl font-black bg-transparent outline-none transition-colors placeholder:text-slate-200" autoFocus />
                      </div>
                      <div className="w-[45%] mb-1">
                        <input type="text" placeholder="写点备注..." value={note} onChange={(e) => setNote(e.target.value)} className="w-full bg-slate-50 border-none rounded-xl px-3 py-3 text-[13px] font-medium outline-none focus:ring-2 focus:ring-indigo-500 placeholder:text-slate-400" />
                      </div>
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between items-center mb-3">
                      <label className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">选择分类</label>
                      <button type="button" onClick={() => { setIsAddModalOpen(false); setView('category-mgr'); }} className="text-[11px] font-bold text-indigo-500 flex items-center gap-1 hover:text-indigo-700 transition-colors bg-indigo-50 px-2 py-1 rounded-md">自定义 <Settings size={12} /></button>
                    </div>
                    <div className="grid grid-cols-4 gap-2.5 max-h-[160px] overflow-y-auto pr-1 pb-1 scrollbar-hide">
                      {categories.map(c => <button key={c.id} type="button" onClick={() => setSelectedCategoryId(c.id)} className={`flex flex-col items-center justify-center py-3 rounded-[1rem] border-2 transition-all ${selectedCategoryId === c.id ? 'border-indigo-600 bg-indigo-50' : 'border-slate-100 bg-white hover:border-slate-200'}`}><div className="w-5 h-5 rounded-full mb-1.5 transition-opacity" style={{ backgroundColor: c.color, opacity: selectedCategoryId === c.id ? 1 : 0.6 }}></div><span className={`text-[11px] font-bold ${selectedCategoryId === c.id ? 'text-indigo-700' : 'text-slate-500'}`}>{c.name}</span></button>)}
                    </div>
                  </div>
                  <button type="submit" className="w-full bg-slate-900 text-white py-4 rounded-2xl font-bold text-[15px] shadow-xl hover:bg-black transition-all active:scale-95">确认保存</button>
                </form>
              </div>
            </div>
          </div>
        )}

        {isQuickInputOpen && (
          <div className="absolute inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-sm" onClick={() => setIsQuickInputOpen(false)}>
            <div className="bg-white w-full rounded-t-[2rem] animate-in slide-in-from-bottom duration-300" onClick={e => e.stopPropagation()}>
              <div className="p-6 pb-8">
                <div className="flex justify-between items-center mb-5">
                  <h3 className="text-xl font-black flex items-center gap-2"><Zap size={18} className="text-indigo-500" />快速记账</h3>
                  <button onClick={() => setIsQuickInputOpen(false)} className="bg-slate-50 text-slate-400 rounded-xl p-2 hover:bg-slate-100 transition-colors"><X size={18} /></button>
                </div>

                {quickStep === 'input' ? (
                  <>
                    <textarea
                      autoFocus
                      rows={4}
                      value={quickInputText}
                      onChange={e => setQuickInputText(e.target.value)}
                      placeholder={"午餐 21，交通 5\n4.29 购物 88，晚餐 35"}
                      className="w-full bg-slate-50 rounded-2xl px-4 py-4 text-[15px] font-medium outline-none focus:ring-2 focus:ring-indigo-500 placeholder:text-slate-300 mb-4 transition-all resize-none leading-relaxed"
                    />
                    <button
                      onClick={() => setQuickStep('preview')}
                      disabled={!quickInputText.trim()}
                      className="w-full bg-slate-900 text-white py-4 rounded-2xl font-bold text-[15px] disabled:opacity-30 active:scale-95 transition-all"
                    >
                      预览录入
                    </button>
                  </>
                ) : (
                  <>
                    <div className="space-y-2 mb-5 max-h-[300px] overflow-y-auto scrollbar-hide">
                      {quickParsed.length === 0 ? (
                        <div className="py-8 text-center text-slate-400 text-sm">没有可识别的内容</div>
                      ) : (
                        quickParsed.map((item, i) => (
                          <div key={i} className={`flex items-center gap-3 p-3 rounded-2xl border transition-all ${item.valid ? 'bg-slate-50 border-transparent' : 'bg-rose-50 border-rose-100'}`}>
                            {item.valid ? (
                              <>
                                <div className="w-9 h-9 rounded-[0.75rem] flex items-center justify-center text-white shrink-0" style={{ backgroundColor: item.catColor }}><Tag size={14} /></div>
                                <div className="flex-1 min-w-0">
                                  <span className="font-bold text-slate-700 text-sm">{item.catName}</span>
                                  <span className="text-slate-400 text-[11px] ml-2">{item.date.slice(5).replace('-', '/')}</span>
                                </div>
                                <span className="font-black text-slate-800 text-[15px]">¥{item.amount.toFixed(2)}</span>
                              </>
                            ) : (
                              <>
                                <div className="w-9 h-9 rounded-[0.75rem] bg-rose-100 flex items-center justify-center shrink-0"><X size={14} className="text-rose-400" /></div>
                                <span className="text-rose-400 text-sm font-medium flex-1 truncate">无法识别：{item.catName}{item.amount ? ` ¥${item.amount}` : ''}</span>
                              </>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                    <div className="flex gap-3">
                      <button
                        onClick={() => setQuickStep('input')}
                        className="bg-slate-100 text-slate-600 py-4 px-5 rounded-2xl font-bold text-[14px] active:scale-95 transition-all whitespace-nowrap"
                      >
                        返回修改
                      </button>
                      <button
                        onClick={handleQuickSubmit}
                        disabled={!quickParsed.some(i => i.valid)}
                        className="flex-1 bg-slate-900 text-white py-4 rounded-2xl font-bold text-[15px] disabled:opacity-30 active:scale-95 transition-all"
                      >
                        {quickParsed.filter(i => i.valid).length > 0
                          ? `确认保存 ${quickParsed.filter(i => i.valid).length} 笔`
                          : '无可保存内容'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {showMonthPicker && (
          <div className="absolute inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-md px-5" onClick={() => setShowMonthPicker(false)}>
            <div className="bg-slate-900 text-white w-full max-w-[300px] rounded-[2rem] p-6 shadow-2xl animate-in zoom-in-95 duration-200 border border-white/10" onClick={e => e.stopPropagation()}>
              <div className="flex justify-between items-center mb-6">
                <button onClick={() => setPickerYear(y => y - 1)} className="p-2.5 bg-white/10 hover:bg-white/20 rounded-full active:scale-95 transition-all"><ChevronLeft size={18}/></button>
                <span className="font-bold text-xl tracking-wider">{pickerYear}年</span>
                <button onClick={() => setPickerYear(y => y + 1)} className="p-2.5 bg-white/10 hover:bg-white/20 rounded-full active:scale-95 transition-all"><ChevronRight size={18}/></button>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {Array.from({length: 12}, (_, i) => i + 1).map(m => {
                  const isSelected = pickerYear === currentDate.getFullYear() && (m - 1) === currentDate.getMonth();
                  return (
                    <button key={m} onClick={() => { navigateMonth(new Date(pickerYear, m - 1, 1)); setShowMonthPicker(false); }} className={`py-3.5 rounded-2xl text-[15px] font-bold transition-all active:scale-95 ${isSelected ? 'bg-white/20 text-white shadow-md border border-white/20' : 'bg-white/5 text-slate-300 hover:bg-white/10 border border-transparent'}`}>
                      {m}月
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        )}

        {showDatePicker && (
          <div className="absolute inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-md px-5" onClick={() => setShowDatePicker(false)}>
            <div className="bg-slate-900 text-white w-full max-w-[320px] rounded-[2rem] p-6 shadow-2xl animate-in zoom-in-95 duration-200 border border-white/10" onClick={e => e.stopPropagation()}>
              <div className="flex justify-between items-center mb-5">
                <button onClick={() => setCalendarDate(new Date(calendarDate.getFullYear(), calendarDate.getMonth() - 1, 1))} className="p-2 bg-white/10 hover:bg-white/20 rounded-full active:scale-95 transition-all"><ChevronLeft size={16}/></button>
                <span className="font-bold text-lg tracking-wider">{calendarDate.getFullYear()}年{calendarDate.getMonth() + 1}月</span>
                <button onClick={() => setCalendarDate(new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1, 1))} className="p-2 bg-white/10 hover:bg-white/20 rounded-full active:scale-95 transition-all"><ChevronRight size={16}/></button>
              </div>
              <div className="grid grid-cols-7 text-center text-[12px] font-bold text-slate-500 mb-3">
                {['日','一','二','三','四','五','六'].map(d => <div key={d}>{d}</div>)}
              </div>
              <div className="grid grid-cols-7 gap-y-2.5 text-center text-[15px]">
                {calendarBlanks.map(b => <div key={`blank-${b}`}></div>)}
                {calendarDays.map(d => {
                  const iterDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth(), d);
                  const isSelected = isSameDate(iterDate, new Date(expenseDate.split('-')[0], expenseDate.split('-')[1]-1, expenseDate.split('-')[2]));
                  const isToday = isSameDate(iterDate, new Date());
                  return (
                    <div key={d} className="flex justify-center">
                      <button onClick={() => { setExpenseDate(getLocalISODate(iterDate)); setShowDatePicker(false); }} className={`w-9 h-9 rounded-full flex items-center justify-center transition-all active:scale-90 ${isSelected ? 'bg-indigo-500 text-white font-bold shadow-lg shadow-indigo-500/30' : isToday ? 'bg-white/20 text-white font-bold' : 'text-slate-300 hover:bg-white/10'}`}>
                        {d}
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};

export default App;