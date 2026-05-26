require('dotenv').config();
const express = require('express');
const cors = require('cors');
const connectDB = require('./db');
const Ticket = require('./ticket');

const app = express();
const PORT = process.env.PORT || 5000;

// Connect to Database
connectDB();

// Middleware
app.use(cors());
app.use(express.json());

// Status Transition Mappings
const ALLOWED_FORWARD = {
  'open': 'in_progress',
  'in_progress': 'resolved',
  'resolved': 'closed'
};

const ALLOWED_BACKWARD = {
  'in_progress': 'open',
  'resolved': 'in_progress',
  'closed': 'resolved'
};

// --- API Endpoints ---

// 1. POST /tickets - Create a ticket
app.post('/tickets', async (req, res) => {
  try {
    const { subject, description, customerEmail, priority, status } = req.body;
    
    // Explicitly reject status if set to anything other than open during creation,
    // or let it default.
    if (status && status !== 'open') {
      return res.status(400).json({ error: 'New tickets must start with "open" status.' });
    }

    const ticket = new Ticket({
      subject,
      description,
      customerEmail,
      priority,
      status: 'open'
    });

    await ticket.save();
    res.status(201).json(ticket);
  } catch (error) {
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({ error: messages.join(', ') });
    }
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// 2. GET /tickets - List tickets with filters
app.get('/tickets', async (req, res) => {
  try {
    const { status, priority, breached } = req.query;
    const dbQuery = {};

    if (status) {
      dbQuery.status = status;
    }
    if (priority) {
      dbQuery.priority = priority;
    }

    // Retrieve and sort by newest
    let tickets = await Ticket.find(dbQuery).sort({ createdAt: -1 });

    // Filter by derived virtual field if provided
    if (breached !== undefined) {
      const isBreached = breached === 'true';
      tickets = tickets.filter(ticket => ticket.slaBreached === isBreached);
    }

    res.json(tickets);
  } catch (error) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// 3. PATCH /tickets/:id - Update status and enforce transitions
app.patch('/tickets/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { status, subject, description, customerEmail, priority } = req.body;

    const ticket = await Ticket.findById(id);
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    const oldStatus = ticket.status;

    // Validate status transitions if status is being updated
    if (status && status !== oldStatus) {
      const isValidForward = ALLOWED_FORWARD[oldStatus] === status;
      const isValidBackward = ALLOWED_BACKWARD[oldStatus] === status;

      if (!isValidForward && !isValidBackward) {
        return res.status(400).json({
          error: `Invalid transition: Cannot move ticket status from "${oldStatus}" to "${status}". Allowed transitions are step-by-step forward (open → in_progress → resolved → closed) or one step backward.`
        });
      }

      // Automatically set / clear resolvedAt
      if (status === 'resolved') {
        ticket.resolvedAt = new Date();
      } else if (oldStatus === 'resolved' && status === 'in_progress') {
        ticket.resolvedAt = null;
      }

      ticket.status = status;
    }

    // Update other fields if supplied
    if (subject !== undefined) ticket.subject = subject;
    if (description !== undefined) ticket.description = description;
    if (customerEmail !== undefined) ticket.customerEmail = customerEmail;
    if (priority !== undefined) ticket.priority = priority;

    await ticket.save();
    res.json(ticket);
  } catch (error) {
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({ error: messages.join(', ') });
    }
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// 4. DELETE /tickets/:id - Delete a ticket
app.delete('/tickets/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const ticket = await Ticket.findByIdAndDelete(id);
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }
    res.json({ message: 'Ticket deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// 5. GET /tickets/stats - Returns status, priority aggregates and active breached count
app.get('/tickets/stats', async (req, res) => {
  try {
    const tickets = await Ticket.find({});
    
    const statusCounts = { open: 0, in_progress: 0, resolved: 0, closed: 0 };
    const priorityCounts = { low: 0, medium: 0, high: 0, urgent: 0 };
    let openBreachedCount = 0;

    tickets.forEach(ticket => {
      if (statusCounts[ticket.status] !== undefined) {
        statusCounts[ticket.status]++;
      }
      if (priorityCounts[ticket.priority] !== undefined) {
        priorityCounts[ticket.priority]++;
      }
      // "currently open" means status is open or in_progress, and SLA breached is true
      const isOpenStatus = ticket.status === 'open' || ticket.status === 'in_progress';
      if (isOpenStatus && ticket.slaBreached) {
        openBreachedCount++;
      }
    });

    res.json({
      status: statusCounts,
      priority: priorityCounts,
      openBreachedCount
    });
  } catch (error) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// Start Server
app.listen(PORT, () => {
  console.log(`DeskFlow server running on port ${PORT}`);
});
