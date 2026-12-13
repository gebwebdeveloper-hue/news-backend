import mongoose from 'mongoose';

const xoMatchSchema = new mongoose.Schema(
  {
    roomCode: { type: String, required: true, unique: true, uppercase: true, trim: true },
    board: {
      type: [String],
      default: () => Array(9).fill(''),
    },
    playerXId: { type: String, required: true },
    playerXName: { type: String, default: 'Player X', trim: true },
    playerOId: { type: String, default: null },
    playerOName: { type: String, default: null, trim: true },
    turn: { type: String, enum: ['X', 'O'], default: 'X' },
    status: { type: String, enum: ['waiting', 'playing', 'finished'], default: 'waiting' },
    winner: { type: String, enum: ['X', 'O', 'draw', ''], default: '' },
    winningLine: { type: [Number], default: [] },
  },
  { timestamps: true }
);

xoMatchSchema.index({ updatedAt: 1 }, { expireAfterSeconds: 86400 });

export default mongoose.model('XoMatch', xoMatchSchema);
