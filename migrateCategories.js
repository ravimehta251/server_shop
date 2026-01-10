const fs = require('fs');
fs.writeFileSync('test_output.txt', 'Code is running at ' + new Date().toISOString());
require('dotenv').config();
const mongoose = require('mongoose');
const Product = require('./models/Product');
const connectDB = require('./config/db');

async function migrate() {
    let log = 'Starting migration...\n';
    try {
        const uri = process.env.MONGO_URI;
        if (!uri) {
            log += 'MONGO_URI is missing!\n';
            fs.writeFileSync('migration_log.txt', log);
            process.exit(1);
        }
        log += 'URI found, connecting...\n';
        fs.writeFileSync('migration_log.txt', log);

        await connectDB();
        log += 'Connected to database...\n';
        fs.writeFileSync('migration_log.txt', log);

        log += 'Updating Female to Her...\n';
        const res1 = await Product.updateMany({ category: { $in: ['Female', 'female'] } }, { category: 'Her' });
        log += `Updated ${res1.modifiedCount} products from Female to Her\n`;
        fs.writeFileSync('migration_log.txt', log);

        log += 'Updating Male to His...\n';
        const res2 = await Product.updateMany({ category: { $in: ['Male', 'male'] } }, { category: 'His' });
        log += `Updated ${res2.modifiedCount} products from Male to His\n`;
        fs.writeFileSync('migration_log.txt', log);

        log += 'Migration completed successfully\n';
        fs.writeFileSync('migration_log.txt', log);
        process.exit(0);
    } catch (err) {
        log += 'Migration failed: ' + err.message + '\n';
        fs.writeFileSync('migration_log.txt', log);
        process.exit(1);
    }
}

migrate();
