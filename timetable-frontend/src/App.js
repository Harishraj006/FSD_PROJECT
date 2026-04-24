import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import './App.css'; 

const API_URL = "http://localhost:5000";

function App() {
  const [view, setView] = useState('login'); 
  const [user, setUser] = useState(null); 
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  
  const [timetable, setTimetable] = useState([]);
  const [section, setSection] = useState('A');
  const semester = '4';
  const [faculties, setFaculties] = useState([]);
  
  const [newFacName, setNewFacName] = useState('');
  const [newFacEmail, setNewFacEmail] = useState('');
  const [newFacSubject, setNewFacSubject] = useState('');

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [leaveDate, setLeaveDate] = useState('');
  const [leaveDay, setLeaveDay] = useState('Monday');
  const [leaveReason, setLeaveReason] = useState('');
  const [pendingLeaves, setPendingLeaves] = useState([]);
  const [notifications, setNotifications] = useState([]);

  // --- MANUAL PROXY STATES ---
  const [managingLeave, setManagingLeave] = useState(null); // stores leave ID
  const [proxyData, setProxyData] = useState(null);
  const [proxySelections, setProxySelections] = useState({}); 

  const fetchTimetable = useCallback(async () => {
    try {
      const res = await axios.get(`${API_URL}/api/timetable/${semester}/${section}`);
      setTimetable(res.data);
    } catch (err) { console.error(err); }
  }, [section, semester]);

  const fetchFaculties = useCallback(async () => {
    try {
      const res = await axios.get(`${API_URL}/api/faculties`);
      setFaculties(res.data);
    } catch (err) { console.error(err); }
  }, []);

  const fetchPendingLeaves = useCallback(async () => {
    try {
      const res = await axios.get(`${API_URL}/api/leave/all`);
      setPendingLeaves(res.data);
    } catch (err) { console.error(err); }
  }, []);

  const fetchNotifications = useCallback(async () => {
    if(!user?.facultyId) return;
    try {
      const res = await axios.get(`${API_URL}/api/notifications/${user.facultyId}`);
      setNotifications(res.data);
    } catch (err) { console.error(err); }
  }, [user]);

  useEffect(() => {
    if (view === 'admin') { 
      fetchTimetable(); fetchFaculties(); fetchPendingLeaves(); 
    } else if (view === 'faculty') {
      fetchTimetable(); fetchNotifications();
    }
  }, [view, fetchTimetable, fetchFaculties, fetchPendingLeaves, fetchNotifications]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const res = await axios.post(`${API_URL}/api/login`, { email: email.toLowerCase().trim(), password });
      if (res.data && res.data.role) { setUser(res.data); setView(res.data.role); }
    } catch (err) { alert(err.response?.data?.message || "Login failed! ❌"); } 
    finally { setIsLoading(false); }
  };

  const handleLogout = () => { setView('login'); setUser(null); setEmail(''); setPassword(''); };

  const generateTimetable = async () => {
    try {
      await axios.post(`${API_URL}/api/generate-timetable`, { semester, section });
      alert("Timetable Generated Successfully! 🚀"); fetchTimetable();
    } catch (err) { alert("Error generating timetable!"); }
  };

  const addFaculty = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API_URL}/api/faculties`, { 
        name: newFacName, email: newFacEmail.toLowerCase().trim(), password: "kec@123", department: "CSE", subjects: [newFacSubject] 
      });
      setNewFacName(''); setNewFacEmail(''); setNewFacSubject(''); fetchFaculties();
    } catch (err) { alert("Error adding faculty!"); }
  };

  const deleteFaculty = async (id) => {
    if(window.confirm("Delete this faculty?")) { 
      await axios.delete(`${API_URL}/api/faculties/${id}`); fetchFaculties(); 
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.post(`${API_URL}/api/change-password`, { facultyId: user.facultyId, oldPassword, newPassword });
      alert(res.data.message); setOldPassword(''); setNewPassword('');
    } catch (err) { alert("Error changing password!"); }
  };

  const applyLeave = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API_URL}/api/leave/apply`, { facultyId: user.facultyId, date: leaveDate, day: leaveDay, reason: leaveReason });
      alert("Leave Request Sent! 📩"); setLeaveDate(''); setLeaveReason(''); setLeaveDay('Monday');
    } catch (err) { alert("Error applying leave!"); }
  };

  // --- MANUAL PROXY FLOW ---
  const openProxyManager = async (facultyId, leaveId, day) => {
    setManagingLeave(leaveId);
    try {
      const res = await axios.get(`${API_URL}/api/proxy-data/${facultyId}/${day}`);
      setProxyData(res.data);
      setProxySelections({});
    } catch (err) { alert("Error loading free faculties!"); }
  };

  const handleProxySelect = (slot, proxyFacId, subject, sectionStr) => {
    setProxySelections(prev => ({
      ...prev,
      [slot]: { slot, proxyFacultyId: proxyFacId, subject, section: sectionStr }
    }));
  };

  const submitManualApproval = async (facultyId, leaveId, date, day) => {
    const assignmentsArray = Object.values(proxySelections);
    if(assignmentsArray.length < proxyData?.classes.length) {
      if(!window.confirm("You haven't assigned proxies for all slots. Approve anyway?")) return;
    }
    
    try {
      await axios.post(`${API_URL}/api/leave/approve-manual`, {
        facultyId, leaveId, date, day, assignments: assignmentsArray
      });
      alert("Leave Approved & Proxies Assigned Successfully! ✅");
      setManagingLeave(null); setProxyData(null);
      fetchPendingLeaves(); 
    } catch (err) { alert("Error approving proxy!"); }
  };

  const downloadPDF = () => {
    const input = document.getElementById('timetable-to-pdf');
    if(!input) return;
    html2canvas(input, { scale: 2 }).then((canvas) => {
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('l', 'mm', 'a4');
      pdf.addImage(imgData, 'PNG', 0, 15, 297, 150);
      pdf.save(`KEC_Timetable_${section}.pdf`);
    });
  };

  if (view === 'login') return (
    <div className="login-wrapper">
      <div className="login-glass-card">
        <h2>KEC Scholar ERP</h2>
        <form onSubmit={handleLogin}>
          <input type="email" className="custom-input" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} required />
          <input type="password" className="custom-input" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} required />
          <button type="submit" className="primary-btn">{isLoading ? "Loading..." : "Login"}</button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="dashboard-container">
      <header className="top-navbar">
        <div>
          <h2 style={{ fontSize: '22px', fontWeight: '700' }}>{view === 'admin' ? '⚙️ Admin Dashboard' : `👋 Welcome, ${user?.name}`}</h2>
        </div>
        <div className="nav-controls">
          <select className="styled-select" value={section} onChange={e => setSection(e.target.value)}>
            {['A','B','C','D','E'].map(s => <option key={s} value={s}>Section {s}</option>)}
          </select>
          {view === 'admin' && <button className="action-btn btn-green" onClick={generateTimetable}>Generate Auto-Timetable</button>}
          <button className="action-btn btn-dark" onClick={downloadPDF}>Download PDF</button>
          <button className="action-btn btn-red" onClick={handleLogout}>Logout</button>
        </div>
      </header>

      <div className="main-grid">
        {/* TIMETABLE VIEW */}
        <div className="timetable-card" id="timetable-to-pdf">
          <h3 style={{ marginBottom: '20px' }}>Weekly Schedule - Section {section}</h3>
          <table className="modern-table">
            <thead>
              <tr><th>Day</th><th>09:00 - 10:00</th><th>10:00 - 11:00</th><th>11:00 - 12:00</th><th>01:00 - 02:00</th><th>02:00 - 03:00</th><th>03:00 - 04:00</th></tr>
            </thead>
            <tbody>
              {['Monday','Tuesday','Wednesday','Thursday','Friday'].map(day => (
                <tr key={day}>
                  <td className="day-cell">{day}</td>
                  {['9:00-10:00','10:00-11:00','11:00-12:00','1:00-2:00','2:00-3:00','3:00-4:00'].map(slot => {
                    const cls = timetable?.find(t => t.day === day && t.slot === slot);
                    const isMine = view === 'faculty' && cls?.faculty?._id === user?.facultyId;
                    let slotClass = "slot-free";
                    if (cls) slotClass = isMine ? "slot-mine" : "slot-occupied";

                    return (
                      <td key={slot}>
                        <div className={`slot-item ${slotClass}`}>
                          <span className="sub-title">{cls ? cls.subject : 'Free Period'}</span>
                          <span className="fac-name">{cls?.faculty?.name || '--'}</span>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* SIDE PANEL */}
        <div className="side-panel">
          {view === 'admin' ? (
            <>
              {/* ADMIN: LEAVE APPROVAL & MANUAL PROXY */}
              <h3 style={{ marginBottom: '15px', color: '#374151' }}>📬 Pending Leaves & Proxies</h3>
              {pendingLeaves.length === 0 ? <p style={{fontSize:'13px', color: '#6b7280'}}>No pending requests.</p> : (
                <div style={{marginBottom: '20px', maxHeight: '400px', overflowY: 'auto'}}>
                  {pendingLeaves.map(fac => fac.leaveRequests.filter(l => l.status === 'Pending').map(leave => (
                    <div key={leave._id} style={{background: '#fffbeb', border: '1px solid #fde68a', padding: '15px', borderRadius: '10px', marginBottom: '10px'}}>
                      <div style={{fontWeight: '600'}}>{fac.name}</div>
                      <div style={{fontSize: '12px', color: '#6b7280', margin: '5px 0'}}>
                        Date: {leave.date} ({leave.day}) | Reason: {leave.reason}
                      </div>

                      {managingLeave !== leave._id ? (
                        <button onClick={() => openProxyManager(fac._id, leave._id, leave.day)} 
                                style={{background: '#3b82f6', color: 'white', border: 'none', padding: '6px 12px', borderRadius: '6px', fontSize: '12px', cursor: 'pointer', marginTop: '5px', width: '100%'}}>
                          Manage Proxy Classes
                        </button>
                      ) : (
                        <div style={{marginTop: '15px', padding: '10px', background: 'white', borderRadius: '8px'}}>
                          <p style={{fontSize: '12px', fontWeight: 'bold', marginBottom: '10px'}}>Assign Free Faculty:</p>
                          {proxyData?.classes.length === 0 ? <p style={{fontSize: '11px', color: 'green'}}>No classes for this faculty on this day.</p> : 
                            proxyData?.classes.map(cls => (
                              <div key={cls.slot} style={{marginBottom: '10px'}}>
                                <span style={{fontSize: '11px', fontWeight: '600'}}>{cls.slot} - Sec {cls.section}</span>
                                <select className="styled-select" style={{width: '100%', fontSize: '12px', padding: '5px'}} 
                                        onChange={(e) => handleProxySelect(cls.slot, e.target.value, cls.subject, cls.section)}>
                                  <option value="">-- Select Proxy Faculty --</option>
                                  {proxyData.proxyOptions[cls.slot]?.map(freeFac => (
                                    <option key={freeFac._id} value={freeFac._id}>{freeFac.name} ({freeFac.subjects[0]})</option>
                                  ))}
                                </select>
                              </div>
                            ))
                          }
                          <button onClick={() => submitManualApproval(fac._id, leave._id, leave.date, leave.day)} 
                                  style={{background: '#10b981', color: 'white', border: 'none', padding: '8px', width: '100%', borderRadius: '6px', fontSize: '12px', cursor: 'pointer', marginTop: '10px', fontWeight: 'bold'}}>
                            Confirm & Approve Leave
                          </button>
                        </div>
                      )}
                    </div>
                  )))}
                </div>
              )}

              <hr style={{margin: '20px 0'}} />
              {/* ADMIN: ADD FACULTY */}
              <h3 style={{ marginBottom: '15px' }}>👨‍🏫 Add New Faculty</h3>
              <form onSubmit={addFaculty}>
                <input className="custom-input" placeholder="Full Name" value={newFacName} onChange={e => setNewFacName(e.target.value)} required />
                <input className="custom-input" type="email" placeholder="Email" value={newFacEmail} onChange={e => setNewFacEmail(e.target.value)} required />
                <select className="custom-input styled-select" style={{width: '100%', marginBottom: '10px'}} value={newFacSubject} onChange={e => setNewFacSubject(e.target.value)} required>
                  <option value="" disabled>Select Subject Handle</option>
                  <option value="Operating Systems">Operating Systems</option>
                  <option value="Database Management">Database Management</option>
                  <option value="Computer Networks">Computer Networks</option>
                  <option value="Data Structures">Data Structures</option>
                  <option value="Software Engineering">Software Engineering</option>
                  <option value="Lab / Practical">Lab / Practical</option>
                </select>
                <button type="submit" className="primary-btn">Create Profile</button>
              </form>
            </>
          ) : (
            <>
              {/* FACULTY VIEW */}
              <h3 style={{ color: '#374151', marginBottom: '15px', fontSize: '18px' }}>🔔 Notifications</h3>
              <div style={{maxHeight: '150px', overflowY: 'auto', marginBottom: '20px'}}>
                {notifications.length === 0 ? <p style={{fontSize:'13px', color: '#6b7280'}}>No alerts.</p> : 
                  notifications.map(n => <div key={n._id} style={{background: '#eff6ff', borderLeft: '4px solid #3b82f6', padding: '12px', borderRadius: '6px', marginBottom: '10px', fontSize: '13px'}}>{n.message}</div>)
                }
              </div>
              <hr style={{margin: '20px 0'}} />
              <h3 style={{ color: '#374151', marginBottom: '15px', fontSize: '18px' }}>🏖️ Apply Leave</h3>
              <form onSubmit={applyLeave} style={{marginBottom: '20px'}}>
                <input type="date" className="custom-input" style={{marginBottom: '10px'}} value={leaveDate} onChange={e => setLeaveDate(e.target.value)} required />
                <select className="custom-input styled-select" style={{width: '100%', marginBottom: '10px'}} value={leaveDay} onChange={e => setLeaveDay(e.target.value)} required>
                  <option value="Monday">Monday</option><option value="Tuesday">Tuesday</option><option value="Wednesday">Wednesday</option><option value="Thursday">Thursday</option><option value="Friday">Friday</option>
                </select>
                <input className="custom-input" style={{marginBottom: '15px'}} placeholder="Reason for leave" value={leaveReason} onChange={e => setLeaveReason(e.target.value)} required />
                <button type="submit" className="primary-btn" style={{padding: '12px', fontSize: '14px', background: '#ec4899'}}>Submit</button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;