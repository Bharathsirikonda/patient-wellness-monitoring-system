import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Users,
  ClipboardList,
  Bell,
  ChartNoAxesCombined,
  Plus,
  Search,
  ArrowUpRight,
  CheckCircle2,
  HeartPulse,
  Menu,
  X,
  RefreshCw,
  CalendarDays,
  FileText,
  Stethoscope,
  ChevronDown,
  AlertCircle,
  ShieldCheck
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid
} from 'recharts';
import { auth, admin, patients, plans, progress, notifications, reports } from './services/api';

const nav = [
  ['Overview', 'overview', HeartPulse],
  ['Patients', 'patients', Users],
  ['Wellness plans', 'plans', ClipboardList],
  ['Progress tracking', 'progress', Activity],
  ['Notifications', 'notifications', Bell],
  ['Reports & analytics', 'reports', ChartNoAxesCombined],
  ['Care team', 'admin', ShieldCheck]
];

export default function App() {
  const [page, setPage] = useState('overview');
  const [people, setPeople] = useState([]);
  const [planList, setPlanList] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [records, setRecords] = useState([]);
  const [reportList, setReportList] = useState([]);
  const [teamUsers, setTeamUsers] = useState([]);
  const [progressSummary, setProgressSummary] = useState(null);
  const [selected, setSelected] = useState(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState('');
  const [mobile, setMobile] = useState(false);
  const [authenticated, setAuthenticated] = useState(() => Boolean(localStorage.getItem('wellness_token')));
  const [editingPlan, setEditingPlan] = useState(null);
  const [form, setForm] = useState({
    name: '',
    age: '',
    email: '',
    phone: '',
    address: '',
    dateOfBirth: '',
    gender: '',
    emergencyContact: '',
    medicalHistory: '',
    allergies: '',
    currentMedications: ''
  });

  const currentUser = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem('wellness_user') || '{}');
    } catch {
      return {};
    }
  }, [authenticated]);

  const isPatient = currentUser.role === 'PATIENT';
  const isAdmin = currentUser.role === 'ADMIN';

  useEffect(() => {
    const expireSession = () => setAuthenticated(false);
    window.addEventListener('wellness:unauthorized', expireSession);
    return () => window.removeEventListener('wellness:unauthorized', expireSession);
  }, []);

  const loadPatientContext = async (patientId) => {
    if (!patientId) {
      setRecords([]);
      setProgressSummary(null);
      return;
    }
    try {
      const [g, sum] = await Promise.all([
        progress.list(patientId),
        progress.summary(patientId, 30)
      ]);
      setRecords(g);
      setProgressSummary(sum);
    } catch {
      setRecords([]);
      setProgressSummary(null);
    }
  };

  const refresh = async () => {
    setLoading(true);
    setError('');
    try {
      const user = JSON.parse(localStorage.getItem('wellness_user') || '{}');
      const patientRole = user.role === 'PATIENT';
      const [p, w, n] = await Promise.all([
        patientRole ? patients.get(user.patientId).then((x) => [x]) : patients.list(),
        plans.list(patientRole ? user.patientId : undefined),
        notifications.list(patientRole ? user.patientId : undefined)
      ]);
      setPeople(p);
      setPlanList(w);
      setAlerts(n);

      const patientId = patientRole ? user.patientId : (selected && p.some((x) => x.patientId === selected) ? selected : p[0]?.patientId);
      if (patientId) {
        setSelected(patientId);
        await loadPatientContext(patientId);
      } else {
        setSelected(null);
        setRecords([]);
        setProgressSummary(null);
      }

      if (user.role === 'ADMIN') {
        admin.listUsers().then(setTeamUsers).catch(() => setTeamUsers([]));
      }
    } catch (e) {
      setError(e.response?.data?.message || 'Cannot connect to the API. Start the Spring Boot backend to load live records.');
      setPeople([]);
      setPlanList([]);
      setAlerts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authenticated) {
      refresh();
    }
  }, [authenticated]);

  const active = people.find((p) => p.patientId === selected) || people[0];

  const stats = useMemo(
    () => ({
      patients: people.length,
      plans: planList.length,
      completed: records.filter((x) => x.completed).length,
      alerts: alerts.filter((x) => !x.read).length
    }),
    [people, planList, records, alerts]
  );

  useEffect(() => {
    if (authenticated && page === 'reports' && active?.patientId) {
      reports.list(active.patientId).then(setReportList).catch(() => setReportList([]));
    }
    if (authenticated && page === 'admin' && isAdmin) {
      admin.listUsers().then(setTeamUsers).catch(() => setTeamUsers([]));
    }
  }, [authenticated, page, selected, people.length]);

  const filtered = people.filter((p) => (p.name + ' ' + p.email).toLowerCase().includes(query.toLowerCase()));

  const openPatient = () => {
    setForm({
      name: '',
      age: '',
      email: '',
      phone: '',
      address: '',
      dateOfBirth: '',
      gender: '',
      emergencyContact: '',
      medicalHistory: '',
      allergies: '',
      currentMedications: ''
    });
    setModal('patient');
  };

  const editPatient = () => {
    if (!active) return;
    setForm({
      name: active.name || '',
      age: active.age || '',
      email: active.email || '',
      phone: active.phone || '',
      address: active.address || '',
      dateOfBirth: active.dateOfBirth || '',
      gender: active.gender || '',
      emergencyContact: active.emergencyContact || '',
      medicalHistory: active.medicalHistory || '',
      allergies: active.allergies || '',
      currentMedications: active.currentMedications || ''
    });
    setModal('editPatient');
  };

  const savePatientEdit = async (e) => {
    e.preventDefault();
    try {
      const updated = await patients.update(active.patientId, {
        ...form,
        age: form.age ? Number(form.age) : null,
        dateOfBirth: form.dateOfBirth || null
      });
      setPeople((v) => v.map((x) => (x.patientId === updated.patientId ? updated : x)));
      setModal('');
    } catch (err) {
      setError(err.response?.data?.message || 'Profile update failed. Check the entered details.');
    }
  };

  const savePatient = async (e) => {
    e.preventDefault();
    try {
      const created = await patients.create({
        ...form,
        age: form.age ? Number(form.age) : null,
        dateOfBirth: form.dateOfBirth || null
      });
      setPeople((v) => [created, ...v]);
      setSelected(created.patientId);
      await loadPatientContext(created.patientId);
      setModal('');
    } catch (err) {
      setError(err.response?.data?.message || 'Patient could not be saved. Check the API connection and form values.');
    }
  };

  const chart = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - 6 + i);
    const key = d.toISOString().slice(0, 10);
    const rows = records.filter((x) => x.entryDate === key);
    const done = rows.filter((x) => x.completed).length;
    return {
      day: d.toLocaleDateString('en-IN', { weekday: 'short' }),
      rate: rows.length ? Math.round((done * 100) / rows.length) : 0,
      hasData: rows.length > 0
    };
  });

  if (!authenticated) {
    return (
      <LoginScreen
        onLogin={async (email, password) => {
          const result = await auth.login({ email, password });
          localStorage.setItem('wellness_token', result.accessToken);
          localStorage.setItem('wellness_user', JSON.stringify(result.user));
          setAuthenticated(true);
        }}
        onRegister={async (data) => {
          const result = await auth.register(data);
          localStorage.setItem('wellness_token', result.accessToken);
          localStorage.setItem('wellness_user', JSON.stringify(result.user));
          setAuthenticated(true);
        }}
      />
    );
  }

  const visibleNav = nav.filter(([, id]) => {
    if (id === 'admin') return isAdmin;
    if (isPatient) return ['overview', 'patients', 'plans', 'progress', 'notifications'].includes(id);
    return true;
  });

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobile ? 'show' : ''}`}>
        <div className="brand">
          <div className="brand-mark">
            <HeartPulse size={22} />
          </div>
          <div>
            <b>wellnest</b>
            <small>CARE MANAGEMENT</small>
          </div>
          <button className="mobile-close" onClick={() => setMobile(false)}>
            <X />
          </button>
        </div>

        <div className="facility">
          <div className="facility-icon">
            <Stethoscope size={18} />
          </div>
          <div>
            <b>Harmony Health</b>
            <small>Primary care facility</small>
          </div>
          <ChevronDown size={15} />
        </div>

        <div className="nav-label">WORKSPACE</div>
        <nav>
          {visibleNav.map(([label, id, Icon]) => (
            <button
              key={id}
              className={`nav-item ${page === id ? 'active' : ''}`}
              onClick={() => {
                setPage(id);
                setMobile(false);
              }}
            >
              <Icon size={18} />
              <span>{label}</span>
              {id === 'notifications' && stats.alerts > 0 && <i>{stats.alerts}</i>}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon">
              <HeartPulse size={17} />
            </div>
            <b>Care starts with insight.</b>
            <p>Keep patient wellness moving forward with consistent tracking.</p>
          </div>
          <div className="profile-mini">
            <div className="avatar">
              {(currentUser.name || 'CA')
                .split(' ')
                .map((x) => x[0])
                .join('')
                .slice(0, 2)}
            </div>
            <div>
              <b>{currentUser.name || 'Care administrator'}</b>
              <small>{currentUser.role || 'Facility workspace'}</small>
            </div>
            <button
              className="logout-link"
              onClick={() => {
                localStorage.removeItem('wellness_token');
                localStorage.removeItem('wellness_user');
                setAuthenticated(false);
              }}
            >
              Sign out
            </button>
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <button className="hamburger" onClick={() => setMobile(true)}>
            <Menu />
          </button>
          <div className="breadcrumb">
            Workspace <span>/</span> <b>{nav.find((n) => n[1] === page)?.[0]}</b>
          </div>
          <div className="top-actions">
            <span className="today">
              <CalendarDays size={15} />{' '}
              {new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
            </span>
            <button className="icon-button" onClick={refresh} title="Refresh">
              <RefreshCw size={17} />
            </button>
            <div className="avatar small-avatar">
              {(currentUser.name || 'PW')
                .split(' ')
                .map((x) => x[0])
                .join('')
                .slice(0, 2)}
            </div>
          </div>
        </header>

        <div className="content">
          <div className="page-heading">
            <div>
              <div className="eyebrow">PATIENT WELLNESS MONITORING</div>
              <h1>{page === 'overview' ? `Welcome, ${currentUser.name || 'Care Team'}` : nav.find((n) => n[1] === page)?.[0]}</h1>
              <p>
                {page === 'overview'
                  ? 'A clear view of patient progress, care plans and daily follow-ups.'
                  : 'Manage patient care with connected records and practical insights.'}
              </p>
            </div>
            <div className="heading-actions">
              <button className="btn secondary" onClick={refresh}>
                <RefreshCw size={16} /> Refresh
              </button>
              {!isPatient && (
                <button className="btn primary" onClick={openPatient}>
                  <Plus size={17} /> Add patient
                </button>
              )}
            </div>
          </div>

          {error && (
            <div className="notice">
              <AlertCircle size={18} />
              <span>{error}</span>
              <button onClick={() => setError('')}>
                <X size={16} />
              </button>
            </div>
          )}

          {loading && (
            <div className="loading">
              <RefreshCw className="spin" size={18} /> Connecting to patient wellness API…
            </div>
          )}

          {page === 'overview' && (
            <>
              <section className="stats-grid">
                <Stat icon={Users} label="Registered patients" value={stats.patients} note="Active patient profiles" tone="blue" />
                <Stat icon={ClipboardList} label="Active wellness plans" value={stats.plans} note="Assigned care plans" tone="purple" />
                <Stat icon={CheckCircle2} label="Tasks completed" value={stats.completed} note="Recorded in selected patient" tone="green" />
                <Stat icon={Bell} label="Open notifications" value={stats.alerts} note="Awaiting attention" tone="orange" />
              </section>

              <section className="overview-grid">
                <div className="panel trend-panel">
                  <div className="panel-head">
                    <div>
                      <h2>Wellness adherence</h2>
                      <p>Daily completion rate for {active?.name || 'the selected patient'}</p>
                    </div>
                    <span className="select-pill">
                      This week <ChevronDown size={14} />
                    </span>
                  </div>
                  <div className="chart-wrap">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chart}>
                        <defs>
                          <linearGradient id="fillRate" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#3978e8" stopOpacity={0.22} />
                            <stop offset="100%" stopColor="#3978e8" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid vertical={false} stroke="#edf1f6" />
                        <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#8491a4', fontSize: 12 }} />
                        <YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fill: '#8491a4', fontSize: 12 }} tickFormatter={(v) => `${v}%`} />
                        <Tooltip formatter={(v) => [`${v}%`, 'Adherence']} />
                        <Area type="monotone" dataKey="rate" stroke="#3978e8" strokeWidth={2.5} fill="url(#fillRate)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="chart-foot">
                    <span>
                      <i className="legend-dot" /> Weekly adherence trend
                    </span>
                    <span>{records.length ? 'Based on recorded activity' : 'No activity data recorded yet'}</span>
                  </div>
                </div>

                <div className="panel focus-panel">
                  <div className="panel-head">
                    <div>
                      <h2>Care overview</h2>
                      <p>Patient activity at a glance</p>
                    </div>
                    <span className="soft-icon">
                      <HeartPulse size={18} />
                    </span>
                  </div>
                  <div className="focus-score">
                    <div className="ring">
                      <div>
                        <b>{progressSummary ? `${progressSummary.completionRate}%` : `${records.length ? Math.round((stats.completed / records.length) * 100) : 0}%`}</b>
                        <small>completion</small>
                      </div>
                    </div>
                    <div>
                      <b>30-day activity</b>
                      <p>Completion for {active?.name || 'the selected patient'} based on recorded entries.</p>
                    </div>
                  </div>
                  <div className="focus-divider" />
                  <div className="focus-row">
                    <span>Patients in workspace</span>
                    <b>{stats.patients}</b>
                  </div>
                  <div className="focus-row">
                    <span>Plans assigned</span>
                    <b>{stats.plans}</b>
                  </div>
                  <div className="focus-row">
                    <span>Unread alerts</span>
                    <b className="orange-text">{stats.alerts}</b>
                  </div>
                </div>
              </section>

              <section className="lower-grid">
                <div className="panel patients-panel">
                  <div className="panel-head">
                    <div>
                      <h2>Patient directory</h2>
                      <p>Recently registered patient profiles</p>
                    </div>
                    <button className="text-link" onClick={() => setPage('patients')}>
                      View all <ArrowUpRight size={15} />
                    </button>
                  </div>
                  <PatientTable
                    rows={people.slice(0, 5)}
                    onSelect={(id) => {
                      setSelected(id);
                      loadPatientContext(id);
                      setPage('patients');
                    }}
                  />
                </div>

                <div className="panel alerts-panel">
                  <div className="panel-head">
                    <div>
                      <h2>Recent notifications</h2>
                      <p>Reminders and care alerts</p>
                    </div>
                    <button className="text-link" onClick={() => setPage('notifications')}>
                      View all <ArrowUpRight size={15} />
                    </button>
                  </div>
                  {alerts.slice(0, 4).map((a) => (
                    <div className="alert-row" key={a.notificationId}>
                      <span className="alert-symbol">
                        <Bell size={15} />
                      </span>
                      <div>
                        <b>{a.message}</b>
                        <small>
                          {a.type} · {new Date(a.createdAt).toLocaleString()}
                        </small>
                      </div>
                    </div>
                  ))}
                  {!alerts.length && <Empty text="No notifications have been recorded yet." />}
                </div>
              </section>
            </>
          )}

          {page === 'patients' && (
            <section className="panel full-panel">
              <div className="panel-head">
                <div>
                  <h2>Patient profiles</h2>
                  <p>Personal details, medical history, allergies, and medications</p>
                </div>
                <div className="search-box">
                  <Search size={16} />
                  <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search patients" />
                </div>
              </div>
              <PatientTable
                rows={filtered}
                onSelect={(id) => {
                  setSelected(id);
                  loadPatientContext(id);
                }}
                onDeactivate={
                  !isPatient
                    ? async (id) => {
                        if (!window.confirm('Deactivate this patient profile and disable its login?')) return;
                        try {
                          await patients.remove(id);
                          const remaining = people.filter((p) => p.patientId !== id);
                          setPeople(remaining);
                          if (selected === id) {
                            const next = remaining[0];
                            setSelected(next?.patientId ?? null);
                            await loadPatientContext(next?.patientId ?? null);
                          }
                        } catch (e) {
                          setError(e.response?.data?.message || 'Unable to deactivate this patient.');
                        }
                      }
                    : undefined
                }
              />
              {active && (
                <div className="patient-detail">
                  <div>
                    <div className="eyebrow">SELECTED PATIENT · PT-{String(active.patientId).padStart(4, '0')}</div>
                    <h2>{active.name}</h2>
                    <p>
                      {active.email} · {active.phone || 'No phone'} · {active.address || 'No address'}
                    </p>
                    <p style={{ marginTop: 6 }}>
                      DOB: {active.dateOfBirth || '—'} · Gender: {active.gender || '—'} · Emergency: {active.emergencyContact || '—'}
                    </p>
                    <p style={{ marginTop: 6 }}>
                      Allergies: {active.allergies || 'None recorded'} · Medications: {active.currentMedications || 'None recorded'}
                    </p>
                  </div>
                  <div className="detail-tags">
                    <span>{active.age ?? '—'} years</span>
                    <span>{active.medicalHistory || 'No medical history added'}</span>
                    <button className="btn secondary" onClick={editPatient}>
                      Edit profile
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {page === 'plans' && (
            <section className="panel full-panel">
              <div className="panel-head">
                <div>
                  <h2>Wellness plans</h2>
                  <p>Personalized plans assigned by healthcare providers</p>
                </div>
                {!isPatient && (
                  <button
                    className="btn primary"
                    onClick={() => {
                      setEditingPlan(null);
                      setModal('plan');
                    }}
                  >
                    <Plus size={16} /> Create plan
                  </button>
                )}
              </div>
              {planList.length ? (
                <div className="plan-grid">
                  {planList.map((p) => (
                    <div className="plan-card" key={p.planId}>
                      <span className="plan-icon">
                        <ClipboardList />
                      </span>
                      <div className="eyebrow">{p.category || 'WELLNESS PLAN'}</div>
                      <h3>{p.planName}</h3>
                      <p>{p.description || 'Personalized patient wellness activities.'}</p>
                      <div className="plan-meta">
                        <span>Patient #{p.patient?.patientId}</span>
                        <span>
                          {p.startDate || 'No start'} → {p.endDate || 'Ongoing'}
                        </span>
                      </div>
                      <div className="activity-chips">
                        {(p.activities || '')
                          .split(',')
                          .filter(Boolean)
                          .slice(0, 4)
                          .map((a) => (
                            <span key={a}>{a.trim()}</span>
                          ))}
                      </div>
                      {!isPatient && (
                        <div className="plan-actions">
                          <button
                            className="text-link"
                            onClick={() => {
                              setEditingPlan(p);
                              setModal('plan');
                            }}
                          >
                            Edit / Reassign
                          </button>
                          <button
                            className="text-link danger-link"
                            onClick={async () => {
                              if (!window.confirm('Archive this wellness plan?')) return;
                              try {
                                await plans.remove(p.planId);
                                setPlanList((v) => v.filter((x) => x.planId !== p.planId));
                              } catch {
                                setError('Unable to archive this plan.');
                              }
                            }}
                          >
                            Archive
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <Empty text="No wellness plans yet. Create a plan and assign it to a patient." />
              )}
            </section>
          )}

          {page === 'progress' && (
            <section className="panel full-panel">
              <div className="panel-head">
                <div>
                  <h2>Progress tracking</h2>
                  <p>
                    Daily activity completion and adherence records
                    {progressSummary ? ` · 30-day rate: ${progressSummary.completionRate}% (${progressSummary.completedActivities}/${progressSummary.totalActivities})` : ''}
                  </p>
                </div>
                <div className="heading-actions">
                  <button className="btn primary" onClick={() => setModal('progress')} disabled={!active}>
                    <Plus size={16} /> Log activity
                  </button>
                  {!isPatient && (
                    <select
                      className="select-pill"
                      value={selected || ''}
                      onChange={(e) => {
                        const id = Number(e.target.value);
                        setSelected(id);
                        loadPatientContext(id);
                      }}
                    >
                      {people.map((p) => (
                        <option value={p.patientId} key={p.patientId}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
              {records.length ? (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Activity</th>
                        <th>Plan</th>
                        <th>Date</th>
                        <th>Notes</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {records.map((r) => (
                        <tr key={r.progressId}>
                          <td>
                            <b>{r.activityName}</b>
                          </td>
                          <td>{r.plan?.planName}</td>
                          <td>{r.entryDate}</td>
                          <td>{r.notes || '—'}</td>
                          <td>
                            <span className={`status ${r.completed ? 'done' : 'pending'}`}>
                              {r.completed ? 'Completed' : 'Pending'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty text="No progress entries for this patient yet. Add progress records through the plan activity workflow." />
              )}
            </section>
          )}

          {page === 'notifications' && (
            <section className="panel full-panel">
              <div className="panel-head">
                <div>
                  <h2>Notifications & alerts</h2>
                  <p>Medication, exercise, follow-up reminders and missed activity alerts</p>
                </div>
                {!isPatient && (
                  <button className="btn primary" onClick={() => setModal('notification')}>
                    <Plus size={16} /> New notification
                  </button>
                )}
              </div>
              {alerts.length ? (
                alerts.map((a) => (
                  <div className="notification-item" key={a.notificationId}>
                    <span className="alert-symbol">
                      <Bell size={17} />
                    </span>
                    <div>
                      <b>{a.message}</b>
                      <p>
                        {a.type} · Audience: {a.audience} · Patient #{a.patient?.patientId} ·{' '}
                        {a.sentAt ? `Sent ${new Date(a.sentAt).toLocaleString()}` : `Scheduled ${new Date(a.scheduledAt).toLocaleString()}`}
                      </p>
                    </div>
                    <span className={`status ${a.read ? 'done' : 'pending'}`}>{a.read ? 'Read' : 'Unread'}</span>
                    {!a.read && (
                      <button
                        className="text-link"
                        onClick={async () => {
                          try {
                            await notifications.markRead(a.notificationId);
                            setAlerts((v) => v.map((x) => (x.notificationId === a.notificationId ? { ...x, read: true } : x)));
                          } catch {
                            setError('Unable to mark notification as read.');
                          }
                        }}
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                ))
              ) : (
                <Empty text="No notifications or alerts have been generated." />
              )}
            </section>
          )}

          {page === 'reports' && (
            <section className="panel full-panel">
              <div className="panel-head">
                <div>
                  <h2>Reporting & analytics</h2>
                  <p>Generate weekly or monthly wellness summaries from database records</p>
                </div>
                <div className="heading-actions">
                  <button
                    className="btn secondary"
                    disabled={!active}
                    onClick={async () => {
                      try {
                        await reports.generate(active.patientId, 'WEEKLY');
                        setReportList(await reports.list(active.patientId));
                      } catch {
                        setError('Weekly report generation failed.');
                      }
                    }}
                  >
                    Weekly report
                  </button>
                  <button
                    className="btn primary"
                    disabled={!active}
                    onClick={async () => {
                      try {
                        await reports.generate(active.patientId, 'MONTHLY');
                        setReportList(await reports.list(active.patientId));
                      } catch {
                        setError('Monthly report generation failed.');
                      }
                    }}
                  >
                    <FileText size={16} /> Monthly report
                  </button>
                </div>
              </div>
              {active ? (
                <>
                  <div className="report-callout">
                    <ChartNoAxesCombined size={24} />
                    <div>
                      <b>Report for {active.name}</b>
                      <p>Reports summarize completed activities, adherence percentage and date ranges from live records.</p>
                    </div>
                  </div>
                  {reportList.length ? (
                    reportList.map((r) => (
                      <div className="notification-item" key={r.reportId}>
                        <span className="alert-symbol">
                          <FileText size={17} />
                        </span>
                        <div>
                          <b>
                            {r.period} wellness report · {r.completionRate}% completion ({r.fromDate} to {r.toDate})
                          </b>
                          <p>
                            {r.summary} · Generated {new Date(r.generatedAt).toLocaleString()}
                          </p>
                        </div>
                      </div>
                    ))
                  ) : (
                    <Empty text="No reports generated yet." />
                  )}
                </>
              ) : (
                <Empty text="Register a patient to generate reports." />
              )}
            </section>
          )}

          {page === 'admin' && isAdmin && (
            <section className="panel full-panel">
              <div className="panel-head">
                <div>
                  <h2>Care team & user accounts</h2>
                  <p>Provision doctor accounts and manage user access</p>
                </div>
                <button className="btn primary" onClick={() => setModal('doctor')}>
                  <Plus size={16} /> Create doctor account
                </button>
              </div>
              {teamUsers.length ? (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Email</th>
                        <th>Role</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {teamUsers.map((u) => (
                        <tr key={u.id}>
                          <td>
                            <b>{u.name}</b>
                          </td>
                          <td>{u.email}</td>
                          <td>{u.role}</td>
                          <td>
                            <span className={`status ${u.enabled ? 'done' : 'pending'}`}>
                              {u.enabled ? 'Enabled' : 'Disabled'}
                            </span>
                          </td>
                          <td>
                            <button
                              className="text-link"
                              onClick={async () => {
                                try {
                                  await admin.setUserEnabled(u.id, !u.enabled);
                                  setTeamUsers((v) => v.map((x) => (x.id === u.id ? { ...x, enabled: !u.enabled } : x)));
                                } catch {
                                  setError('Unable to update user status.');
                                }
                              }}
                            >
                              {u.enabled ? 'Disable' : 'Enable'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty text="No user accounts found." />
              )}
            </section>
          )}
        </div>
      </main>

      {modal === 'editPatient' && (
        <Modal title="Update patient profile" onClose={() => setModal('')}>
          <form className="form-grid" onSubmit={savePatientEdit}>
            <Field label="Full name" required value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
            <Field label="Age" type="number" required value={form.age} onChange={(v) => setForm({ ...form, age: v })} />
            <Field label="Email address" type="email" required value={form.email} onChange={(v) => setForm({ ...form, email: v })} />
            <Field label="Phone number" value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} />
            <Field label="Address" value={form.address} onChange={(v) => setForm({ ...form, address: v })} />
            <Field label="Date of birth" type="date" value={form.dateOfBirth} onChange={(v) => setForm({ ...form, dateOfBirth: v })} />
            <label className="field">
              Gender
              <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                <option value="">Prefer not to say</option>
                <option>Female</option>
                <option>Male</option>
                <option>Other</option>
              </select>
            </label>
            <Field label="Emergency contact" value={form.emergencyContact} onChange={(v) => setForm({ ...form, emergencyContact: v })} />
            <Field label="Allergies" value={form.allergies} onChange={(v) => setForm({ ...form, allergies: v })} />
            <label className="field wide">
              Medical history
              <textarea value={form.medicalHistory} onChange={(e) => setForm({ ...form, medicalHistory: e.target.value })} />
            </label>
            <label className="field wide">
              Current medications
              <textarea value={form.currentMedications} onChange={(e) => setForm({ ...form, currentMedications: e.target.value })} />
            </label>
            <div className="modal-actions">
              <button type="button" className="btn secondary" onClick={() => setModal('')}>
                Cancel
              </button>
              <button className="btn primary">Save changes</button>
            </div>
          </form>
        </Modal>
      )}

      {modal === 'patient' && (
        <Modal title="Register a patient" onClose={() => setModal('')}>
          <form className="form-grid" onSubmit={savePatient}>
            <Field label="Full name" required value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
            <Field label="Age" type="number" required value={form.age} onChange={(v) => setForm({ ...form, age: v })} />
            <Field label="Email address" type="email" required value={form.email} onChange={(v) => setForm({ ...form, email: v })} />
            <Field label="Phone number" value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} />
            <Field label="Address" value={form.address} onChange={(v) => setForm({ ...form, address: v })} />
            <Field label="Date of birth" type="date" value={form.dateOfBirth} onChange={(v) => setForm({ ...form, dateOfBirth: v })} />
            <label className="field">
              Gender
              <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                <option value="">Prefer not to say</option>
                <option>Female</option>
                <option>Male</option>
                <option>Other</option>
              </select>
            </label>
            <Field label="Emergency contact" value={form.emergencyContact} onChange={(v) => setForm({ ...form, emergencyContact: v })} />
            <Field label="Allergies" value={form.allergies} onChange={(v) => setForm({ ...form, allergies: v })} />
            <label className="field wide">
              Medical history
              <textarea value={form.medicalHistory} onChange={(e) => setForm({ ...form, medicalHistory: e.target.value })} />
            </label>
            <label className="field wide">
              Current medications
              <textarea value={form.currentMedications} onChange={(e) => setForm({ ...form, currentMedications: e.target.value })} />
            </label>
            <div className="modal-actions">
              <button type="button" className="btn secondary" onClick={() => setModal('')}>
                Cancel
              </button>
              <button className="btn primary">Register patient</button>
            </div>
          </form>
        </Modal>
      )}

      {modal === 'plan' && (
        <Modal
          title={editingPlan ? 'Edit wellness plan' : 'Create wellness plan'}
          onClose={() => {
            setModal('');
            setEditingPlan(null);
          }}
        >
          <PlanForm
            people={people}
            initial={editingPlan}
            onCancel={() => {
              setModal('');
              setEditingPlan(null);
            }}
            onSave={async (data) => {
              try {
                if (editingPlan) {
                  const updated = await plans.update(editingPlan.planId, data);
                  setPlanList((v) => v.map((x) => (x.planId === updated.planId ? updated : x)));
                } else {
                  const created = await plans.create(data);
                  setPlanList((v) => [created, ...v]);
                }
                setModal('');
                setEditingPlan(null);
              } catch (e) {
                setError(e.response?.data?.message || 'Could not save the wellness plan. Check the selected patient and date range.');
              }
            }}
          />
        </Modal>
      )}

      {modal === 'progress' && (
        <Modal title="Log daily activity" onClose={() => setModal('')}>
          <ProgressForm
            plans={planList.filter((p) => p.patient?.patientId === active?.patientId)}
            active={active}
            onCancel={() => setModal('')}
            onSave={async (data) => {
              try {
                await progress.record(data);
                await loadPatientContext(active.patientId);
                setModal('');
              } catch (e) {
                setError(e.response?.data?.message || 'Unable to save progress. Check that the selected plan belongs to this patient.');
              }
            }}
          />
        </Modal>
      )}

      {modal === 'notification' && (
        <Modal title="Create notification" onClose={() => setModal('')}>
          <NotificationForm
            people={people}
            onCancel={() => setModal('')}
            onSave={async (data) => {
              try {
                const n = await notifications.create(data);
                setAlerts((v) => [n, ...v]);
                setModal('');
              } catch (e) {
                setError(e.response?.data?.message || 'Could not create notification. Check the API connection.');
              }
            }}
          />
        </Modal>
      )}

      {modal === 'doctor' && (
        <Modal title="Create doctor account" onClose={() => setModal('')}>
          <DoctorForm
            onCancel={() => setModal('')}
            onSave={async (data) => {
              try {
                await admin.createDoctor(data);
                setTeamUsers(await admin.listUsers());
                setModal('');
              } catch (e) {
                setError(e.response?.data?.message || 'Could not create doctor account.');
              }
            }}
          />
        </Modal>
      )}
    </div>
  );
}

function LoginScreen({ onLogin, onRegister }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [medicalHistory, setMedicalHistory] = useState('');
  const [registerMode, setRegisterMode] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="brand login-brand">
          <div className="brand-mark">
            <HeartPulse size={22} />
          </div>
          <div>
            <b>wellnest</b>
            <small>CARE MANAGEMENT</small>
          </div>
        </div>
        <div className="eyebrow">SECURE FACILITY ACCESS</div>
        <h1>{registerMode ? 'Create your patient account' : 'Welcome back'}</h1>
        <p>{registerMode ? 'Register to view your wellness plan and track daily activities.' : 'Sign in to manage patient wellness and care plans.'}</p>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError('');
            try {
              if (registerMode) {
                await onRegister({
                  name,
                  email,
                  password,
                  age: age ? Number(age) : null,
                  phone,
                  address,
                  medicalHistory
                });
              } else {
                await onLogin(email, password);
              }
            } catch (err) {
              setError(err.response?.data?.message || 'Request failed. Check your details and try again.');
            } finally {
              setBusy(false);
            }
          }}
        >
          {registerMode && (
            <>
              <label className="field">
                Full name
                <input value={name} onChange={(e) => setName(e.target.value)} required />
              </label>
              <label className="field">
                Age
                <input type="number" min="0" max="120" value={age} onChange={(e) => setAge(e.target.value)} />
              </label>
              <label className="field">
                Phone number
                <input value={phone} onChange={(e) => setPhone(e.target.value)} />
              </label>
              <label className="field">
                Address
                <input value={address} onChange={(e) => setAddress(e.target.value)} />
              </label>
              <label className="field">
                Medical history
                <textarea value={medicalHistory} onChange={(e) => setMedicalHistory(e.target.value)} />
              </label>
            </>
          )}
          <label className="field">
            Email address
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" />
          </label>
          <label className="field">
            Password
            <input
              type="password"
              minLength={10}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete={registerMode ? 'new-password' : 'current-password'}
            />
          </label>
          {error && <div className="login-error">{error}</div>}
          <button className="btn primary login-submit" disabled={busy}>
            {busy ? 'Please wait…' : registerMode ? 'Create patient account' : 'Sign in securely'}
          </button>
        </form>

        <button
          className="login-toggle"
          onClick={() => {
            setRegisterMode(!registerMode);
            setError('');
          }}
        >
          {registerMode ? 'Already registered? Sign in' : 'New patient? Create an account'}
        </button>
        <small className="login-foot">Healthcare team accounts are provisioned by the facility administrator.</small>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value, note, tone }) {
  return (
    <div className="stat-card">
      <div className={`stat-icon ${tone}`}>
        <Icon size={19} />
      </div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-note">{note}</div>
    </div>
  );
}

function PatientTable({ rows, onSelect, onDeactivate }) {
  return rows.length ? (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Patient</th>
            <th>Age</th>
            <th>Contact</th>
            <th>Medical background</th>
            <th>Status</th>
            {onDeactivate && <th>Action</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.patientId} onClick={() => onSelect(p.patientId)} className="click-row">
              <td>
                <div className="patient-cell">
                  <span className="avatar patient-avatar">
                    {p.name
                      .split(' ')
                      .map((x) => x[0])
                      .join('')
                      .slice(0, 2)}
                  </span>
                  <div>
                    <b>{p.name}</b>
                    <small>PT-{String(p.patientId).padStart(4, '0')}</small>
                  </div>
                </div>
              </td>
              <td>{p.age ?? '—'}</td>
              <td>{p.email}</td>
              <td>{p.medicalHistory || '—'}</td>
              <td>
                <span className="status done">Active</span>
              </td>
              {onDeactivate && (
                <td>
                  <button
                    className="text-link danger-link"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeactivate(p.patientId);
                    }}
                  >
                    Deactivate
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty text="No patient records found. Register your first patient to begin." />
  );
}

function Empty({ text }) {
  return (
    <div className="empty">
      <div>
        <Activity size={22} />
      </div>
      <p>{text}</p>
    </div>
  );
}

function Modal({ title, children, onClose }) {
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-button" onClick={onClose}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Field({ label, value, onChange, type = 'text', required = false }) {
  return (
    <label className="field">
      {label}
      {required && <em>*</em>}
      <input type={type} value={value} required={required} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function PlanForm({ people, onCancel, onSave, initial }) {
  const [f, setF] = useState(() => ({
    planName: initial?.planName || '',
    description: initial?.description || '',
    category: initial?.category || 'GENERAL',
    activities: initial?.activities || '',
    startDate: initial?.startDate || '',
    endDate: initial?.endDate || '',
    patientId: initial?.patient?.patientId || people[0]?.patientId || ''
  }));

  const templates = {
    GENERAL: {
      planName: 'Balanced Wellness Plan',
      category: 'GENERAL',
      activities: 'Walk 30 minutes, Drink 8 glasses of water, 10 minutes meditation',
      description: 'A balanced daily wellness routine.'
    },
    DIET: {
      planName: 'Healthy Eating Plan',
      category: 'DIET',
      activities: 'Eat a balanced breakfast, Include vegetables at lunch, Limit sugary drinks',
      description: 'Daily nutrition and hydration goals.'
    },
    EXERCISE: {
      planName: 'Beginner Activity Plan',
      category: 'EXERCISE',
      activities: 'Walk 30 minutes, Stretch for 10 minutes, Complete light mobility exercises',
      description: 'A gradual physical activity routine.'
    },
    MEDICATION: {
      planName: 'Medication Adherence Plan',
      category: 'MEDICATION',
      activities: 'Take morning medication, Take evening medication, Record any side effects',
      description: 'Medication reminders and adherence tracking.'
    }
  };

  return (
    <form
      className="form-grid"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          ...f,
          startDate: f.startDate || null,
          endDate: f.endDate || null,
          patient: { patientId: Number(f.patientId) }
        });
      }}
    >
      <label className="field wide">
        Start from a template
        <select
          value="CUSTOM"
          onChange={(e) => {
            if (e.target.value !== 'CUSTOM') setF({ ...f, ...templates[e.target.value] });
          }}
        >
          <option value="CUSTOM">Custom plan</option>
          <option value="GENERAL">Balanced wellness</option>
          <option value="DIET">Healthy eating</option>
          <option value="EXERCISE">Beginner activity</option>
          <option value="MEDICATION">Medication adherence</option>
        </select>
      </label>
      <Field label="Plan name" required value={f.planName} onChange={(v) => setF({ ...f, planName: v })} />
      <label className="field">
        Patient
        <select value={f.patientId} onChange={(e) => setF({ ...f, patientId: e.target.value })}>
          {people.map((p) => (
            <option key={p.patientId} value={p.patientId}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        Category
        <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
          <option>GENERAL</option>
          <option>DIET</option>
          <option>EXERCISE</option>
          <option>MEDICATION</option>
          <option>MEDITATION</option>
        </select>
      </label>
      <Field label="Start date" type="date" value={f.startDate} onChange={(v) => setF({ ...f, startDate: v })} />
      <Field label="End date" type="date" value={f.endDate} onChange={(v) => setF({ ...f, endDate: v })} />
      <label className="field wide">
        Activities (comma separated)
        <textarea
          value={f.activities}
          onChange={(e) => setF({ ...f, activities: e.target.value })}
          placeholder="Walk 30 minutes, Yoga, Take medicine"
        />
      </label>
      <label className="field wide">
        Description
        <textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      </label>
      <div className="modal-actions">
        <button type="button" className="btn secondary" onClick={onCancel}>
          Cancel
        </button>
        <button className="btn primary" disabled={!people.length}>
          {initial ? 'Save changes' : 'Create plan'}
        </button>
      </div>
    </form>
  );
}

function ProgressForm({ plans, active, onCancel, onSave }) {
  const [planId, setPlanId] = useState(plans[0]?.planId || '');
  const [activityName, setActivityName] = useState('');
  const [completed, setCompleted] = useState(true);
  const [entryDate, setEntryDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');

  const selectedPlan = plans.find((p) => p.planId === Number(planId));
  const activityOptions = (selectedPlan?.activities || '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);

  return (
    <form
      className="form-grid"
      onSubmit={(e) => {
        e.preventDefault();
        const activityKey = activityName
          .toLowerCase()
          .trim()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
        onSave({
          patient: { patientId: active.patientId },
          plan: { planId: Number(planId) },
          activityKey,
          activityName,
          completed,
          entryDate,
          notes
        });
      }}
    >
      <label className="field wide">
        Patient
        <input value={active?.name || ''} readOnly />
      </label>
      <label className="field wide">
        Wellness plan
        <select value={planId} onChange={(e) => setPlanId(e.target.value)}>
          {plans.map((p) => (
            <option key={p.planId} value={p.planId}>
              {p.planName}
            </option>
          ))}
        </select>
      </label>
      <label className="field wide">
        Activity
        <select required value={activityName} onChange={(e) => setActivityName(e.target.value)}>
          <option value="">Select a planned activity</option>
          {activityOptions.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </label>
      <Field label="Activity date" type="date" value={entryDate} onChange={setEntryDate} />
      <label className="field">
        Completion status
        <select value={completed ? 'true' : 'false'} onChange={(e) => setCompleted(e.target.value === 'true')}>
          <option value="true">Completed</option>
          <option value="false">Not completed</option>
        </select>
      </label>
      <label className="field wide">
        Notes
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>
      <div className="modal-actions">
        <button type="button" className="btn secondary" onClick={onCancel}>
          Cancel
        </button>
        <button className="btn primary" disabled={!plans.length || !activityOptions.length}>
          Save progress
        </button>
      </div>
    </form>
  );
}

function NotificationForm({ people, onCancel, onSave }) {
  const [f, setF] = useState({
    patientId: people[0]?.patientId || '',
    type: 'REMINDER',
    audience: 'PATIENT',
    message: '',
    scheduledAt: ''
  });

  return (
    <form
      className="form-grid"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          ...f,
          scheduledAt: f.scheduledAt || null,
          patient: { patientId: Number(f.patientId) }
        });
      }}
    >
      <label className="field wide">
        Patient
        <select value={f.patientId} onChange={(e) => setF({ ...f, patientId: e.target.value })}>
          {people.map((p) => (
            <option key={p.patientId} value={p.patientId}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        Type
        <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
          <option>REMINDER</option>
          <option>MEDICATION</option>
          <option>EXERCISE</option>
          <option>FOLLOW_UP</option>
          <option>MISSED_ACTIVITY</option>
        </select>
      </label>
      <label className="field">
        Audience
        <select value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })}>
          <option>PATIENT</option>
          <option>PROVIDER</option>
        </select>
      </label>
      <label className="field">
        Schedule time
        <input type="datetime-local" value={f.scheduledAt} onChange={(e) => setF({ ...f, scheduledAt: e.target.value })} />
      </label>
      <label className="field wide">
        Message
        <textarea required value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} />
      </label>
      <div className="modal-actions">
        <button type="button" className="btn secondary" onClick={onCancel}>
          Cancel
        </button>
        <button className="btn primary" disabled={!people.length}>
          Create notification
        </button>
      </div>
    </form>
  );
}

function DoctorForm({ onCancel, onSave }) {
  const [f, setF] = useState({ name: '', email: '', password: '' });
  return (
    <form
      className="form-grid"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(f);
      }}
    >
      <Field label="Doctor full name" required value={f.name} onChange={(v) => setF({ ...f, name: v })} />
      <Field label="Email address" type="email" required value={f.email} onChange={(v) => setF({ ...f, email: v })} />
      <label className="field wide">
        Temporary password (min 12 chars)
        <input
          type="password"
          minLength={12}
          required
          value={f.password}
          onChange={(e) => setF({ ...f, password: e.target.value })}
        />
      </label>
      <div className="modal-actions">
        <button type="button" className="btn secondary" onClick={onCancel}>
          Cancel
        </button>
        <button className="btn primary">Create doctor</button>
      </div>
    </form>
  );
}
