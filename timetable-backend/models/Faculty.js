// 1. Mongoose-ah ulla kondu varom (Ithu miss aagiruchu)
const mongoose = require('mongoose');

// 2. Unnoda Schema (Ithu correct-ah thaan irukku)
const facultySchema = new mongoose.Schema({
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true }, 
    password: { type: String, required: true }, 
    role: { type: String, default: 'faculty' }, // admin or faculty
    department: { type: String, required: true },
    subjects: [{ type: String }],
    leaveRequests: [{
        date: String,
        day: String,
        reason: String,
        status: { type: String, default: 'Pending' }
    }]
});

// 3. Schema-va veliya anupurom (Ithu thaan romba mukkiyam!)
module.exports = mongoose.model('Faculty', facultySchema);