const mongoose = require('mongoose');

// Individual violation event
const violationSchema = new mongoose.Schema({
  type: {
    type: String,
    required: true,
    enum: [
      'tab_switch',
      'window_blur',
      'window_resize',
      'right_click',
      'copy_shortcut',
      'paste_shortcut',
      'cut_shortcut',
      'select_all_shortcut',
      'devtools_open',
      'fullscreen_exit',
      'mouse_leave',
      'clipboard_copy'
    ]
  },
  timestamp: { type: Date, required: true },
  detail: { type: String, default: '' } // Extra info (e.g., copied text snippet)
});

const examSessionSchema = new mongoose.Schema({
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  exam: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Exam',
    required: true
  },
  startTime: { type: Date, default: Date.now },
  endTime: { type: Date },
  violations: [violationSchema],
  // answers[i] = index of selected option for question i (-1 = not answered)
  answers: [{ type: Number, default: -1 }],
  score: { type: Number, default: 0 },           // Exam score in percentage
  credibilityScore: { type: Number, default: 100 }, // 0–100, AI generated
  credibilityReport: { type: String, default: '' }, // AI narrative text
  status: {
    type: String,
    enum: ['in-progress', 'submitted'],
    default: 'in-progress'
  }
}, { timestamps: true });

module.exports = mongoose.model('ExamSession', examSessionSchema);
