import { useState, useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Plus, X, BookOpen, ImageIcon, Pencil, Check } from 'lucide-react';
import { collection, getDocs, doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { toDateStr, GOALS } from '../lib/goals';
import { useDay } from '../hooks/useDay';
import { useSettings } from '../hooks/useSettings';
import { compressImage } from '../lib/imageUtils';

const MOODS = [
  { value: 'great', emoji: '😄', label: 'Great' },
  { value: 'good',  emoji: '🙂', label: 'Good'  },
  { value: 'okay',  emoji: '😐', label: 'Okay'  },
  { value: 'low',   emoji: '😕', label: 'Low'   },
  { value: 'bad',   emoji: '😞', label: 'Bad'   },
];

const COUNTER_GOALS = {
  water:   { unit: 'ml',   logKey: 'waterLog',   placeholder: 'How many ml?' },
  protein: { unit: 'g',    logKey: 'proteinLog',  placeholder: 'How many grams?' },
  kcals:   { unit: 'kcal', logKey: 'kcalsLog',    placeholder: 'How many kcal?' },
};

const C = {
  bg: '#E8F0FA', card: '#FFFFFF', green: '#4A7C59',
  border: 'rgba(0,0,0,0.07)', shadow: '0 2px 12px rgba(0,0,0,0.06)',
  muted: '#9C9490', text: '#1A1A1A',
};

function getHeatColor(pct) {
  if (pct === undefined) return null;
  if (pct === 0) return '#E8756A';
  if (pct < 50) return '#E8A84A';
  if (pct < 80) return '#A8C840';
  return '#4A7C59';
}

function getWeekKey(date) {
  const d = new Date(date);
  d.setHours(0,0,0,0);
  d.setDate(d.getDate() + 3 - ((d.getDay()+6)%7));
  const w1 = new Date(d.getFullYear(),0,4);
  const wk = 1 + Math.round(((d-w1)/86400000 - 3 + ((w1.getDay()+6)%7))/7);
  return `${d.getFullYear()}-W${String(wk).padStart(2,'0')}`;
}

function SectionLabel({ children }) {
  return <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1.2,
    textTransform: 'uppercase', color: C.muted, marginBottom: 12 }}>{children}</p>;
}

function DayEditSheet({ dateStr, onClose, onDayUpdated }) {
  const { day, loading, updateGoal, updateJournal, updateMood, addLog, removeLog, addPhoto, removePhoto } = useDay(dateStr);
  const { descriptions } = useSettings();
  const [journalText, setJournalText] = useState('');
  const [journalSaved, setJournalSaved] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [addingFor, setAddingFor] = useState(null);
  const [addInput, setAddInput] = useState('');
  const [logOpenFor, setLogOpenFor] = useState(null);
  const fileRef = useRef();

  const date = new Date(dateStr + 'T12:00:00');
  const label = date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  const openAdd = (goalId) => { setAddingFor(goalId); setAddInput(''); setLogOpenFor(null); };
  const closeAdd = () => { setAddingFor(null); setAddInput(''); };
  const toggleLog = (goalId) => setLogOpenFor(prev => prev === goalId ? null : goalId);

  const confirmAdd = async (goalId) => {
    const val = parseInt(addInput, 10);
    if (!val || val <= 0) return;
    await addLog(goalId, val);
    closeAdd();
    onDayUpdated?.();
  };

  const handleGoalToggle = async (goalId, value) => {
    await updateGoal(goalId, value);
    onDayUpdated?.();
  };

  const handleMood = async (value) => {
    await updateMood(value);
    onDayUpdated?.();
  };

  const handleJournalBlur = async () => {
    const text = journalText !== '' ? journalText : (day?.journal || '');
    await updateJournal(text);
    setJournalSaved(true);
    setTimeout(() => setJournalSaved(false), 2000);
    onDayUpdated?.();
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    try {
      const base64 = await compressImage(file);
      await addPhoto(base64);
      onDayUpdated?.();
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const goals = day?.goals || {};
  const completedCount = Object.values(goals).filter(Boolean).length;
  const percent = Math.round((completedCount / GOALS.length) * 100);
  const journalValue = journalText !== '' ? journalText : (day?.journal || '');

  return (
    <>
      {/* Backdrop */}
      <div onClick={onClose} style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)',
        zIndex: 200, backdropFilter: 'blur(4px)',
      }} />

      {/* Sheet */}
      <div style={{
        position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 201,
        background: '#fff', borderRadius: '24px 24px 0 0',
        maxHeight: '90dvh', overflow: 'auto',
        paddingBottom: 'calc(24px + env(safe-area-inset-bottom))',
        boxShadow: '0 -8px 40px rgba(0,0,0,0.15)',
      }}>
        {/* Handle */}
        <div style={{ display: 'flex', justifyContent: 'center', padding: '12px 0 4px' }}>
          <div style={{ width: 36, height: 4, background: '#E0DAD5', borderRadius: 2 }} />
        </div>

        <div style={{ padding: '8px 20px 20px', display: 'flex', flexDirection: 'column', gap: 24 }}>
          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <p style={{ fontSize: 13, color: C.muted, marginBottom: 2 }}>{label}</p>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 10, height: 10, borderRadius: '50%', background: getHeatColor(percent) || '#DDD' }} />
                <span style={{ fontSize: 15, fontWeight: 600 }}>{percent}% completed</span>
              </div>
            </div>
            <button onClick={onClose} style={{ background: '#E8F0FA', border: 'none', borderRadius: '50%',
              width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <X size={16} color={C.muted} />
            </button>
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', padding: '24px 0', color: C.muted, fontSize: 14 }}>Loading…</div>
          ) : (
            <>
              {/* Mood */}
              <div>
                <SectionLabel>How was your mood?</SectionLabel>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                  {MOODS.map((m) => {
                    const selected = day?.mood === m.value;
                    return (
                      <button key={m.value} onClick={() => handleMood(selected ? null : m.value)} style={{
                        flex: 1, display: 'flex', flexDirection: 'column',
                        alignItems: 'center', justifyContent: 'center',
                        gap: 5, padding: '12px 4px', borderRadius: 18, border: 'none', cursor: 'pointer',
                        background: selected ? 'rgba(74,124,89,0.12)' : C.card,
                        boxShadow: selected ? 'none' : C.shadow,
                        outline: selected ? '1.5px solid rgba(74,124,89,0.35)' : `1px solid ${C.border}`,
                        transition: 'all 0.15s',
                        transform: selected ? 'scale(1.06)' : 'scale(1)',
                      }}>
                        <span style={{ fontSize: 26, lineHeight: 1 }}>{m.emoji}</span>
                        <span style={{ fontSize: 10, fontWeight: 600, color: selected ? C.green : C.muted }}>{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Goals */}
              <div>
                <SectionLabel>Daily Goals</SectionLabel>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {GOALS.map((goal) => {
                    const done = !!goals[goal.id];
                    const cfg = COUNTER_GOALS[goal.id];
                    const log = cfg ? (day?.[cfg.logKey] || []) : [];
                    const total = log.reduce((s, e) => s + e.amount, 0);
                    const hasCounter = !!cfg;
                    const isAdding = addingFor === goal.id;
                    const isLogOpen = logOpenFor === goal.id;
                    const btnRadius = hasCounter ? '18px 18px 0 0' : '18px';
                    const cardOutline = done ? '1px solid rgba(74,124,89,0.25)' : `1px solid ${C.border}`;

                    return (
                      <div key={goal.id}>
                        <button onClick={() => handleGoalToggle(goal.id, !done)} style={{
                          width: '100%', display: 'flex', alignItems: 'center', gap: 14,
                          padding: '14px 16px', borderRadius: btnRadius, border: 'none', cursor: 'pointer',
                          background: done ? 'rgba(74,124,89,0.1)' : C.card,
                          boxShadow: done ? 'none' : C.shadow,
                          outline: cardOutline, transition: 'all 0.2s', textAlign: 'left',
                        }}>
                          <div style={{
                            width: 42, height: 42, borderRadius: 14, flexShrink: 0,
                            background: done ? 'rgba(74,124,89,0.15)' : '#EBF2FA',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: done ? 0 : 20, transition: 'all 0.2s',
                          }}>
                            {done ? <Check size={20} color={C.green} strokeWidth={2.5} /> : goal.emoji}
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <p style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.2,
                              color: done ? C.green : C.text,
                              textDecoration: done ? 'line-through' : 'none', opacity: done ? 0.75 : 1,
                            }}>{goal.label}</p>
                            <p style={{ fontSize: 12, color: C.muted, marginTop: 2, overflow: 'hidden',
                              textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{descriptions[goal.id]}</p>
                          </div>
                          <div style={{
                            width: 24, height: 24, borderRadius: '50%', flexShrink: 0,
                            border: done ? 'none' : '2px solid #DDD8D3',
                            background: done ? C.green : 'transparent',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                          }}>
                            {done && <Check size={13} color="#fff" strokeWidth={3} />}
                          </div>
                        </button>

                        {hasCounter && (
                          <div style={{
                            background: done ? 'rgba(74,124,89,0.06)' : '#EEF4FB',
                            borderRadius: '0 0 18px 18px',
                            outline: cardOutline, outlineOffset: -1,
                            padding: '10px 16px 12px',
                            boxShadow: done ? 'none' : C.shadow,
                          }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                              <span style={{ fontSize: 20, fontWeight: 800, color: done ? C.green : C.text }}>
                                {total.toLocaleString()}
                                <span style={{ fontSize: 12, fontWeight: 500, color: C.muted, marginLeft: 4 }}>{cfg.unit}</span>
                              </span>
                              <div style={{ display: 'flex', gap: 8 }}>
                                <button onClick={() => { closeAdd(); toggleLog(goal.id); }} style={{
                                  width: 32, height: 32, borderRadius: 10, border: 'none', cursor: 'pointer',
                                  background: isLogOpen ? '#E8756A22' : '#DCE8F2',
                                  color: isLogOpen ? '#E8756A' : C.muted,
                                  fontSize: 18, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center',
                                }}>−</button>
                                <button onClick={() => isAdding ? closeAdd() : openAdd(goal.id)} style={{
                                  width: 32, height: 32, borderRadius: 10, border: 'none', cursor: 'pointer',
                                  background: isAdding ? C.green + '33' : C.green, color: '#fff',
                                  fontSize: 18, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center',
                                  boxShadow: isAdding ? 'none' : '0 2px 8px rgba(74,124,89,0.3)',
                                }}>+</button>
                              </div>
                            </div>
                            {isAdding && (
                              <div style={{ display: 'flex', gap: 8, marginTop: 10, alignItems: 'center' }}>
                                <input autoFocus type="number" inputMode="numeric"
                                  value={addInput} onChange={e => setAddInput(e.target.value)}
                                  onKeyDown={e => { if (e.key === 'Enter') confirmAdd(goal.id); if (e.key === 'Escape') closeAdd(); }}
                                  placeholder={cfg.placeholder}
                                  style={{ flex: 1, background: '#fff', border: `1px solid ${C.border}`,
                                    borderRadius: 10, padding: '8px 12px', fontSize: 15,
                                    outline: 'none', fontFamily: 'inherit', color: C.text }} />
                                <button onClick={() => confirmAdd(goal.id)} style={{
                                  width: 34, height: 34, borderRadius: 10, border: 'none', cursor: 'pointer',
                                  background: C.green, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                }}><Check size={16} strokeWidth={3} /></button>
                                <button onClick={closeAdd} style={{
                                  width: 34, height: 34, borderRadius: 10, border: 'none', cursor: 'pointer',
                                  background: '#DCE8F2', color: C.muted, display: 'flex', alignItems: 'center', justifyContent: 'center',
                                }}><X size={15} /></button>
                              </div>
                            )}
                            {isLogOpen && (
                              <div style={{ marginTop: 10 }}>
                                {log.length === 0 ? (
                                  <p style={{ fontSize: 12, color: C.muted, fontStyle: 'italic' }}>No entries yet.</p>
                                ) : (
                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                    {log.map(e => (
                                      <div key={e.id} style={{
                                        display: 'flex', alignItems: 'center', gap: 5,
                                        background: '#fff', border: `1px solid ${C.border}`,
                                        borderRadius: 8, padding: '4px 8px 4px 10px', fontSize: 13, fontWeight: 600,
                                      }}>
                                        {e.amount.toLocaleString()}{cfg.unit}
                                        <button onClick={() => { removeLog(goal.id, e.id); onDayUpdated?.(); }} style={{
                                          background: 'none', border: 'none', cursor: 'pointer',
                                          color: '#E8756A', padding: 0, lineHeight: 1, fontSize: 16, fontWeight: 700,
                                        }}>×</button>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Journal */}
              <div>
                <SectionLabel>
                  Journal {journalSaved && <span style={{ color: C.green, textTransform: 'none', letterSpacing: 0, fontWeight: 500 }}>· Saved</span>}
                </SectionLabel>
                <div style={{ background: C.card, borderRadius: 20, boxShadow: C.shadow, border: `1px solid ${C.border}` }}>
                  <textarea style={{
                    width: '100%', padding: '16px', background: 'transparent', border: 'none',
                    resize: 'none', outline: 'none', fontSize: 15, lineHeight: 1.6,
                    color: C.text, fontFamily: "'Inter', sans-serif", borderRadius: 20, minHeight: 100,
                    boxSizing: 'border-box',
                  }}
                    placeholder="How was your day? Write a few words…"
                    value={journalValue}
                    onChange={(e) => setJournalText(e.target.value)}
                    onBlur={handleJournalBlur}
                  />
                </div>
              </div>

              {/* Photos */}
              <div>
                <SectionLabel>Photos</SectionLabel>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  {(day?.photos || []).map((photo) => (
                    <div key={photo.id} style={{ position: 'relative', width: 90, height: 90, borderRadius: 16, overflow: 'hidden', boxShadow: C.shadow }}>
                      <img src={photo.base64} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      <button onClick={() => { removePhoto(photo.id); onDayUpdated?.(); }} style={{
                        position: 'absolute', top: 5, right: 5,
                        background: 'rgba(0,0,0,0.5)', border: 'none', borderRadius: '50%',
                        width: 22, height: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
                      }}>
                        <X size={12} color="#fff" />
                      </button>
                    </div>
                  ))}
                  <button onClick={() => fileRef.current?.click()} disabled={uploading} style={{
                    width: 90, height: 90, borderRadius: 16,
                    border: '2px dashed #D5CFC9', background: 'rgba(255,255,255,0.6)',
                    display: 'flex', flexDirection: 'column', alignItems: 'center',
                    justifyContent: 'center', gap: 5, cursor: uploading ? 'default' : 'pointer',
                    color: C.muted, opacity: uploading ? 0.5 : 1,
                  }}>
                    <ImageIcon size={22} color={C.muted} />
                    <span style={{ fontSize: 10, fontWeight: 600 }}>{uploading ? 'Saving…' : 'Add photo'}</span>
                  </button>
                  <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handlePhotoUpload} />
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}

export default function Calendar() {
  const { user } = useAuth();
  const today = new Date();
  const [viewDate, setViewDate] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [allDays, setAllDays] = useState({});
  const [weekOffset, setWeekOffset] = useState(0);
  const [weekGoals, setWeekGoals] = useState([]);
  const [newGoal, setNewGoal] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingText, setEditingText] = useState('');
  const [selectedDate, setSelectedDate] = useState(null);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const monthLabel = viewDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  useEffect(() => {
    if (!user) return;
    getDocs(collection(db, 'users', user.uid, 'days')).then(snap => {
      const data = {};
      snap.forEach(d => { data[d.id] = d.data(); });
      setAllDays(data);
    });
  }, [user?.uid, year, month]);

  const getWeekStart = (offset) => {
    const now = new Date();
    const mon = new Date(now);
    mon.setDate(now.getDate() - ((now.getDay()+6)%7) + offset*7);
    mon.setHours(0,0,0,0);
    return mon;
  };
  const weekStart = getWeekStart(weekOffset);
  const weekKey = getWeekKey(weekStart);
  const weekLabel = weekOffset === 0 ? 'This Week' : weekOffset === -1 ? 'Last Week'
    : weekStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  useEffect(() => {
    if (!user) return;
    getDoc(doc(db, 'users', user.uid, 'weeklyGoals', weekKey))
      .then(snap => setWeekGoals(snap.exists() ? (snap.data().goals||[]) : []));
  }, [user?.uid, weekKey]);

  const saveWeekGoals = async (goals) => {
    setWeekGoals(goals);
    await setDoc(doc(db, 'users', user.uid, 'weeklyGoals', weekKey), { goals });
  };

  const addWeekGoal = async () => {
    if (!newGoal.trim()) return;
    await saveWeekGoals([...weekGoals, { id: Date.now(), text: newGoal.trim(), completed: false }]);
    setNewGoal('');
  };

  const deleteWeekGoal = async (id) => {
    await saveWeekGoals(weekGoals.filter(g => g.id !== id));
  };

  const startEdit = (g) => { setEditingId(g.id); setEditingText(g.text); };

  const commitEdit = async (id) => {
    if (!editingText.trim()) return;
    await saveWeekGoals(weekGoals.map(g => g.id === id ? { ...g, text: editingText.trim() } : g));
    setEditingId(null);
    setEditingText('');
  };

  // Build grid
  const daysInMonth = new Date(year, month+1, 0).getDate();
  const firstDay = ((new Date(year, month, 1).getDay()+6)%7);
  const prevMonthDays = new Date(year, month, 0).getDate();
  const cells = [];
  for (let i = firstDay-1; i >= 0; i--) cells.push({ day: prevMonthDays-i, current: false });
  for (let d = 1; d <= daysInMonth; d++) cells.push({ day: d, current: true });
  while (cells.length % 7 !== 0) cells.push({ day: cells.length-daysInMonth-firstDay+1, current: false });

  const todayStr = toDateStr();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: 28, fontWeight: 700, textAlign: 'center' }}>
        Calendar
      </h1>

      {/* Month nav */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button onClick={() => setViewDate(new Date(year,month-1,1))} style={{ background: 'none', border: 'none', padding: 8, cursor: 'pointer', color: C.muted }}>
          <ChevronLeft size={22} />
        </button>
        <span style={{ fontWeight: 700, fontSize: 16 }}>{monthLabel}</span>
        <button onClick={() => setViewDate(new Date(year,month+1,1))} style={{ background: 'none', border: 'none', padding: 8, cursor: 'pointer', color: C.muted }}>
          <ChevronRight size={22} />
        </button>
      </div>

      {/* Weekday headers */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', textAlign: 'center', marginBottom: -8 }}>
        {['M','T','W','T','F','S','S'].map((d,i) => (
          <div key={i} style={{ fontSize: 12, fontWeight: 600, color: C.muted, padding: '4px 0' }}>{d}</div>
        ))}
      </div>

      {/* Calendar grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 5 }}>
        {cells.map((cell, i) => {
          if (!cell.current) return (
            <div key={i} style={{ aspectRatio: '1', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, color: '#D5CFC9' }}>{cell.day}</div>
          );
          const dateStr = `${year}-${String(month+1).padStart(2,'0')}-${String(cell.day).padStart(2,'0')}`;
          const data = allDays[dateStr];
          const pct = data?.completionPercent;
          const color = getHeatColor(pct);
          const isToday = dateStr === todayStr;

          const isFuture = dateStr > todayStr;

          return (
            <button key={i} onClick={() => !isFuture && setSelectedDate(dateStr)} style={{
              aspectRatio: '1', display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 13, fontWeight: 600, borderRadius: 12, border: 'none',
              cursor: isFuture ? 'default' : 'pointer',
              background: color || '#fff',
              color: color ? '#fff' : isFuture ? '#C0C0C0' : '#1A1A1A',
              boxShadow: color ? '0 2px 8px rgba(0,0,0,0.12)' : '0 1px 4px rgba(0,0,0,0.06)',
              outline: isToday ? `2.5px solid ${C.green}` : 'none',
              outlineOffset: isToday ? 2 : 0,
              opacity: isFuture ? 0.4 : 1,
              transition: 'transform 0.1s',
            }}>
              {cell.day}
            </button>
          );
        })}
      </div>

      {/* Legend */}
      <div style={{ display: 'flex', justifyContent: 'center', gap: 20 }}>
        {[['#E8756A','0%'],['#E8A84A','50%'],['#4A7C59','100%']].map(([color,label]) => (
          <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: C.muted }}>
            <div style={{ width: 10, height: 10, borderRadius: '50%', background: color }} />
            {label}
          </div>
        ))}
      </div>

      {/* Weekly Goals */}
      <div>
        <SectionLabel>Weekly Goals</SectionLabel>
        <div style={{ background: C.card, borderRadius: 20, boxShadow: C.shadow, border: `1px solid ${C.border}`, overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 16px', borderBottom: `1px solid ${C.border}` }}>
            <button onClick={() => setWeekOffset(o=>o-1)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.muted, padding: 4 }}>
              <ChevronLeft size={18} />
            </button>
            <span style={{ fontWeight: 700, fontSize: 14 }}>{weekLabel}</span>
            <button onClick={() => setWeekOffset(o=>o+1)} disabled={weekOffset>=0}
              style={{ background: 'none', border: 'none', cursor: weekOffset>=0 ? 'default':'pointer', color: C.muted, padding: 4, opacity: weekOffset>=0?0.3:1 }}>
              <ChevronRight size={18} />
            </button>
          </div>
          <div style={{ padding: '12px 16px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            {weekGoals.map(g => (
              <div key={g.id} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {/* Toggle checkbox */}
                <button onClick={() => saveWeekGoals(weekGoals.map(wg => wg.id===g.id?{...wg,completed:!wg.completed}:wg))}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, flexShrink: 0 }}>
                  <div style={{
                    width: 22, height: 22, borderRadius: '50%',
                    border: g.completed ? 'none' : '2px solid #D5CFC9',
                    background: g.completed ? C.green : 'transparent',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    {g.completed && <svg width="10" height="10" viewBox="0 0 12 12"><polyline points="2,6 5,9 10,3" stroke="white" strokeWidth="2" fill="none" strokeLinecap="round"/></svg>}
                  </div>
                </button>

                {/* Text or inline edit input */}
                {editingId === g.id ? (
                  <>
                    <input
                      autoFocus
                      value={editingText}
                      onChange={e => setEditingText(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') commitEdit(g.id); if (e.key === 'Escape') setEditingId(null); }}
                      style={{ flex: 1, background: '#EBF2FA', border: 'none', borderRadius: 10,
                        padding: '6px 10px', fontSize: 14, outline: 'none', fontFamily: 'inherit' }}
                    />
                    <button onClick={() => commitEdit(g.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, color: C.green }}>
                      <Check size={16} />
                    </button>
                    <button onClick={() => setEditingId(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, color: C.muted }}>
                      <X size={15} />
                    </button>
                  </>
                ) : (
                  <>
                    <span style={{ flex: 1, fontSize: 14, color: g.completed ? C.muted : C.text,
                      textDecoration: g.completed ? 'line-through' : 'none' }}>{g.text}</span>
                    <button onClick={() => startEdit(g)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, color: C.muted, opacity: 0.6 }}>
                      <Pencil size={14} />
                    </button>
                    <button onClick={() => deleteWeekGoal(g.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, color: '#E8756A', opacity: 0.7 }}>
                      <X size={15} />
                    </button>
                  </>
                )}
              </div>
            ))}
            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <input value={newGoal} onChange={e=>setNewGoal(e.target.value)}
                onKeyDown={e=>e.key==='Enter'&&addWeekGoal()}
                placeholder="Add a goal for this week…"
                style={{ flex: 1, background: '#EBF2FA', border: 'none', borderRadius: 12, padding: '10px 14px', fontSize: 14, outline: 'none', fontFamily: 'inherit' }} />
              <button onClick={addWeekGoal} style={{
                width: 38, height: 38, borderRadius: 12, background: C.green,
                border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '0 2px 8px rgba(74,124,89,0.3)',
              }}>
                <Plus size={18} color="#fff" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {selectedDate && (
        <DayEditSheet
          dateStr={selectedDate}
          onClose={() => setSelectedDate(null)}
          onDayUpdated={() => {
            if (!user) return;
            getDocs(collection(db, 'users', user.uid, 'days')).then(snap => {
              const data = {};
              snap.forEach(d => { data[d.id] = d.data(); });
              setAllDays(data);
            });
          }}
        />
      )}

      <div style={{ height: 8 }} />
    </div>
  );
}
