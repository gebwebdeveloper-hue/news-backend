import mongoose from 'mongoose';

const dotsMatchSchema = new mongoose.Schema(
  {
    roomCode: { type: String, required: true, unique: true, uppercase: true, trim: true },
    size: { type: Number, default: 4, min: 3, max: 5 },
    hLines: { type: [Boolean], default: () => Array(20).fill(false) },
    vLines: { type: [Boolean], default: () => Array(20).fill(false) },
    boxes: { type: [String], default: () => Array(16).fill('') },
    player1Id: { type: String, required: true },
    player1Name: { type: String, default: 'Player 1', trim: true },
    player2Id: { type: String, default: null },
    player2Name: { type: String, default: null, trim: true },
    turn: { type: String, enum: ['P1', 'P2'], default: 'P1' },
    scores: {
      P1: { type: Number, default: 0 },
      P2: { type: Number, default: 0 },
    },
    status: { type: String, enum: ['waiting', 'playing', 'finished'], default: 'waiting' },
    winner: { type: String, enum: ['P1', 'P2', 'draw', ''], default: '' },
  },
  { timestamps: true }
);

dotsMatchSchema.index({ updatedAt: 1 }, { expireAfterSeconds: 86400 });

export default mongoose.model('DotsMatch', dotsMatchSchema);
