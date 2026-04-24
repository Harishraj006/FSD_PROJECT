const mongoose = require('mongoose');

const timetableSchema = new mongoose.Schema({
    faculty: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'Faculty', // Ithu namma Faculty model kooda connect aagum
        required: true 
    },
    subject: { type: String, required: true },
    day: { 
        type: String, 
        enum: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
        required: true 
    },
    slot: { 
        type: String, 
        enum: ['9:00-10:00', '10:00-11:00', '11:00-12:00', '1:00-2:00', '2:00-3:00', '3:00-4:00'],
        required: true 
    },
    semester: { type: String, required: true },
    section: { type: String, required: true } // e.g., 'A', 'B'
});

// Oru faculty-ku ore time-la rendu class vara koodathu (Conflict Prevention)
timetableSchema.index({ faculty: 1, day: 1, slot: 1 }, { unique: true });

module.exports = mongoose.model('Timetable', timetableSchema);