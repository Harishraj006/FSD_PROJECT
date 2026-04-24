const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();

const Faculty = require('./models/Faculty'); 
const Timetable = require('./models/Timetable');

const app = express();
app.use(express.json());
app.use(cors()); 

const mongoURI = process.env.MONGO_URI || 'mongodb+srv://admin:admin123@cluster0.lz8v3ja.mongodb.net/collegeERP';

const notificationSchema = new mongoose.Schema({
    facultyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Faculty' },
    message: String,
    date: { type: Date, default: Date.now },
    isRead: { type: Boolean, default: false }
});
const Notification = mongoose.model('Notification', notificationSchema);

const createAdmin = async () => {
    try {
        const adminEmail = "admin@kec.edu";
        const adminExists = await Faculty.findOne({ email: adminEmail });
        if (!adminExists) {
            await new Faculty({
                name: "College Admin", email: adminEmail, password: "admin123", 
                department: "ADMIN", role: "admin", subjects: []
            }).save();
            console.log("⭐ Admin Created: admin@kec.edu / admin123");
        } else { console.log("ℹ️ Admin Account Ready."); }
    } catch (err) { console.error("❌ Admin Creation Error:", err); }
};

mongoose.connect(mongoURI).then(() => {
      console.log("MongoDB Database Connected! 🚀🟢"); createAdmin();
}).catch(err => console.log("MongoDB Connection Error: ", err));

app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) return res.status(400).json({ message: "Email and Password missing!" });
        const user = await Faculty.findOne({ email: email.toLowerCase().trim() });
        if (!user) return res.status(401).json({ message: "User not found! ❌" });
        if (user.password === password) {
            return res.status(200).json({ message: `Welcome ${user.name}!`, role: user.role || 'faculty', facultyId: user._id, name: user.name });
        } else {
            return res.status(401).json({ message: "Invalid Password! ❌" });
        }
    } catch (error) { res.status(500).json({ message: "Server Error" }); }
});

app.post('/api/change-password', async (req, res) => {
    try {
        const { facultyId, oldPassword, newPassword } = req.body;
        const user = await Faculty.findById(facultyId);
        if (!user) return res.status(404).json({ message: "User not found!" });
        if (user.password !== oldPassword) return res.status(400).json({ message: "Incorrect current password! ❌" });
        user.password = newPassword;
        await user.save();
        res.status(200).json({ message: "Password updated successfully! ✅" });
    } catch (error) { res.status(500).json({ message: "Server error" }); }
});

app.post('/api/faculties', async (req, res) => {
    try {
        let { name, email, password, department, subjects } = req.body;
        await new Faculty({ name, email: email.toLowerCase().trim(), password, department: department || "CSE", subjects: subjects || [], role: 'faculty' }).save();
        res.status(201).json({ message: "Faculty Added! ✅" });
    } catch (error) { res.status(500).json({ message: error.message }); }
});

app.get('/api/faculties', async (req, res) => {
    const faculties = await Faculty.find({ role: 'faculty' });
    res.json(faculties);
});

app.delete('/api/faculties/:id', async (req, res) => {
    await Faculty.findByIdAndDelete(req.params.id);
    res.json({ message: "Deleted!" });
});

// --- FIX 1: SMART TIMETABLE GENERATION (Strictly 1 Faculty per Subject per Section) ---
app.post('/api/generate-timetable', async (req, res) => {
    const { semester, section } = req.body;
    try {
        const faculties = await Faculty.find({ role: 'faculty' });
        if (faculties.length < 5) return res.status(400).json({ message: "Generate panna atleast 5 faculties thevai!" });

        await Timetable.deleteMany({ semester, section });

        // LOGIC: Ensure exactly ONE faculty per unique subject is picked for this section.
        let sortedFaculties = [...faculties];
        // Reverse array for Section B so different staff gets picked if duplicates exist
        if (['B', 'D'].includes(section)) sortedFaculties.reverse(); 

        const sectionFaculties = [];
        const seenSubjects = new Set();

        for (let f of sortedFaculties) {
            let subj = f.subjects[0] || 'General';
            if (!seenSubjects.has(subj)) {
                seenSubjects.add(subj);
                sectionFaculties.push(f);
            }
        }

        if (sectionFaculties.length === 0) return res.status(400).json({ message: "No unique subjects found!" });

        const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
        const slots = ['9:00-10:00', '10:00-11:00', '11:00-12:00', '1:00-2:00', '2:00-3:00', '3:00-4:00'];
        const newTimetableEntries = [];

        for (let d = 0; d < days.length; d++) {
            // Fill 6 slots strictly with the selected unique faculties
            let dailySchedule = [];
            while(dailySchedule.length < slots.length) {
                dailySchedule.push(...sectionFaculties);
            }
            dailySchedule = dailySchedule.slice(0, 6).sort(() => 0.5 - Math.random());

            for (let s = 0; s < slots.length; s++) {
                let assignedFac = dailySchedule[s]; 
                newTimetableEntries.push({
                    faculty: assignedFac._id, subject: assignedFac.subjects[0] || 'Lab / General',
                    day: days[d], slot: slots[s], semester, section
                });
            }
        }
        await Timetable.insertMany(newTimetableEntries);
        res.status(201).json({ message: `Timetable for Section ${section} Generated! 🚀` });
    } catch (error) { res.status(500).json({ message: "Error generating timetable" }); }
});

app.get('/api/timetable/:semester/:section', async (req, res) => {
    const data = await Timetable.find({ semester: req.params.semester, section: req.params.section }).populate('faculty');
    res.json(data);
});

// --- FIX 2: LEAVE & MANUAL PROXY SYSTEM ---
app.post('/api/leave/apply', async (req, res) => {
    try {
        const { facultyId, date, day, reason } = req.body;
        const faculty = await Faculty.findById(facultyId);
        faculty.leaveRequests.push({ date, day, reason, status: 'Pending' });
        await faculty.save();
        res.status(200).json({ message: "Leave Request Submitted! ✅" });
    } catch (err) { res.status(500).json({ message: "Error applying leave" }); }
});

app.get('/api/leave/all', async (req, res) => {
    try {
        const list = await Faculty.find({ "leaveRequests.status": "Pending" }, "name department leaveRequests");
        res.status(200).json(list);
    } catch (err) { res.status(500).json({ message: "Error fetching leaves" }); }
});

// Admin fetches free faculties for specific absent slots
app.get('/api/proxy-data/:facultyId/:day', async (req, res) => {
    try {
        const { facultyId, day } = req.params;
        const classes = await Timetable.find({ faculty: facultyId, day }).lean();
        
        const proxyOptions = {};
        for(let cls of classes) {
            const busy = await Timetable.find({ day, slot: cls.slot }).select('faculty');
            const busyIds = busy.map(f => f.faculty.toString());
            const free = await Faculty.find({ _id: { $nin: busyIds }, role: 'faculty', _id: { $ne: facultyId } }).select('name subjects');
            proxyOptions[cls.slot] = free;
        }
        res.json({ classes, proxyOptions });
    } catch (error) { res.status(500).json({ message: "Error fetching proxy data" }); }
});

// Admin Submits Manual Proxy Selection
app.post('/api/leave/approve-manual', async (req, res) => {
    try {
        const { facultyId, leaveId, assignments, date, day } = req.body;
        
        const faculty = await Faculty.findById(facultyId);
        const leave = faculty.leaveRequests.id(leaveId);
        leave.status = 'Approved';
        await faculty.save();

        for(let assign of assignments) {
            if(assign.proxyFacultyId) {
                const notifMsg = `🔔 PROXY CLASS: You are assigned for ${assign.subject} (${assign.section}) on ${date} (${day}) at ${assign.slot}.`;
                await new Notification({ facultyId: assign.proxyFacultyId, message: notifMsg }).save();
            }
        }
        res.status(200).json({ message: "Leave Approved & Proxies Assigned! ✅" });
    } catch (err) { res.status(500).json({ message: "Error approving proxy" }); }
});

app.get('/api/notifications/:facultyId', async (req, res) => {
    const notifs = await Notification.find({ facultyId: req.params.facultyId }).sort({ date: -1 });
    res.json(notifs);
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`🚀 Server running on: http://localhost:${PORT}`);
});