const mongoose = require('mongoose');

const SLA_TARGETS_MINUTES = {
  urgent: 60,      // 1 hour
  high: 240,       // 4 hours
  medium: 1440,    // 24 hours
  low: 4320        // 72 hours
};

const ticketSchema = new mongoose.Schema({
  subject: {
    type: String,
    required: [true, 'Subject is required'],
    trim: true
  },
  description: {
    type: String,
    required: [true, 'Description is required'],
    trim: true
  },
  customerEmail: {
    type: String,
    required: [true, 'Customer email is required'],
    trim: true,
    lowercase: true,
    validate: {
      validator: function(v) {
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
      },
      message: props => `${props.value} is not a valid email address!`
    }
  },
  priority: {
    type: String,
    required: [true, 'Priority is required'],
    enum: {
      values: ['low', 'medium', 'high', 'urgent'],
      message: '{VALUE} is not a valid priority. Must be: low, medium, high, urgent'
    }
  },
  status: {
    type: String,
    enum: {
      values: ['open', 'in_progress', 'resolved', 'closed'],
      message: '{VALUE} is not a valid status'
    },
    default: 'open'
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  resolvedAt: {
    type: Date,
    default: null
  }
});

// Define virtuals for ageMinutes and slaBreached
ticketSchema.virtual('ageMinutes').get(function() {
  const endTime = this.resolvedAt ? new Date(this.resolvedAt) : new Date();
  const diffMs = endTime - new Date(this.createdAt);
  const age = Math.floor(diffMs / 60000);
  return age >= 0 ? age : 0;
});

ticketSchema.virtual('slaBreached').get(function() {
  const targetMinutes = SLA_TARGETS_MINUTES[this.priority] || 0;
  const endTime = this.resolvedAt ? new Date(this.resolvedAt) : new Date();
  const diffMs = endTime - new Date(this.createdAt);
  const elapsedMinutes = diffMs / 60000;
  return elapsedMinutes > targetMinutes;
});

// Configure Schema to output virtuals when converting to JSON or Object
ticketSchema.set('toJSON', { virtuals: true });
ticketSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Ticket', ticketSchema);
