const dotenv = require('dotenv');
require('colors');

// Load settings before app.js reads NODE_ENV
dotenv.config({ path: './config/config.env' });

const connectDB = require('./config/db');
const app = require('./app');

connectDB();

const PORT = process.env.PORT || 5000;

app.listen(PORT, console.log(`Server running in ${process.env.NODE_ENV} mode on port ${PORT}`.yellow.bold));
