const { PrismaClient } = require('./node_modules/@prisma/client/index-browser');
const prisma = new PrismaClient();
prisma.\$connect().then(() => { console.log('Connected!'); prisma.\$disconnect(); }).catch(e => { console.log('Error:', e.message); prisma.\$disconnect(); process.exit(1); });
