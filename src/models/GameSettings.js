import mongoose from 'mongoose';

const localizedQuestionSchema = new mongoose.Schema(
  {
    q: { type: String, default: '' },
    options: { type: [String], default: ['', '', '', ''] },
    answer: { type: Number, default: 0, min: 0, max: 3 },
  },
  { _id: false }
);

const quizQuestionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    stage: { type: Number, default: 1, min: 1, max: 5 },
    bn: { type: localizedQuestionSchema, required: true },
    en: { type: localizedQuestionSchema, required: true },
  },
  { _id: false }
);

const gameSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'main', unique: true },
    enabledGames: {
      xo: { type: Boolean, default: true },
      dots: { type: Boolean, default: true },
      crossword: { type: Boolean, default: true },
      sudoku: { type: Boolean, default: true },
      quiz: { type: Boolean, default: true },
    },
    quizQuestions: { type: [quizQuestionSchema], default: [] },
  },
  { timestamps: true }
);

export default mongoose.model('GameSettings', gameSettingsSchema);
