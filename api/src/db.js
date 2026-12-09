// Selecciona PostgreSQL cuando se configura DATABASE_URL; en caso contrario usa SQLite.
module.exports = process.env.DATABASE_URL
    ? require('./db-postgres')
    : require('./db-sqlite');
