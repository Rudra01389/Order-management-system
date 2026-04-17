require('dotenv').config();
const express = require('express');
const { Pool } = require('pg');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_change_in_prod';

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── Database Connection ──────────────────────────────────────────────────────
const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'order_management',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '',
});

pool.connect((err, client, done) => {
  if (err) {
    console.error('❌ Database connection failed:', err.message);
  } else {
    console.log('✅ Connected to PostgreSQL');
    done();
  }
});

// ─── Helpers ──────────────────────────────────────────────────────────────────
const logQuery = async (queryText, operationType) => {
  try {
    await pool.query(
      'INSERT INTO query_history (query_text, operation_type) VALUES ($1, $2)',
      [queryText, operationType]
    );
  } catch (err) {
    console.error('Failed to log query:', err.message);
  }
};

// ─── Auth Middleware ──────────────────────────────────────────────────────────
const authenticate = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Access denied. No token.' });

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch {
    res.status(403).json({ error: 'Invalid or expired token.' });
  }
};

// POST /login
app.post('/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password)
    return res.status(400).json({ error: 'Username and password required.' });

  try {
    const result = await pool.query(
      'SELECT * FROM admin_users WHERE username = $1', [username]
    );
    if (result.rows.length === 0)
      return res.status(401).json({ error: 'Invalid credentials.' });

    const admin = result.rows[0];
    const valid = await bcrypt.compare(password, admin.password_hash);
    if (!valid)
      return res.status(401).json({ error: 'Invalid credentials.' });

    const token = jwt.sign(
      { id: admin.id, username: admin.username },
      JWT_SECRET,
      { expiresIn: '8h' }
    );

    res.json({ token, username: admin.username });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error.' });
  }
});

// GET /products
app.get('/products', authenticate, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM products ORDER BY id ASC');
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /products
app.post('/products', authenticate, async (req, res) => {
  const { name, price, stock } = req.body;
  if (!name || price == null || stock == null)
    return res.status(400).json({ error: 'name, price, stock are required.' });

  const query = `INSERT INTO products (name, price, stock) VALUES ('${name}', ${price}, ${stock}) RETURNING *`;
  try {
    const result = await pool.query(
      'INSERT INTO products (name, price, stock) VALUES ($1, $2, $3) RETURNING *',
      [name, price, stock]
    );
    await logQuery(query, 'INSERT');
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /products/:id
app.put('/products/:id', authenticate, async (req, res) => {
  const { id } = req.params;
  const { name, price, stock } = req.body;
  const query = `UPDATE products SET name='${name}', price=${price}, stock=${stock} WHERE id=${id}`;
  try {
    const result = await pool.query(
      'UPDATE products SET name=$1, price=$2, stock=$3 WHERE id=$4 RETURNING *',
      [name, price, stock, id]
    );
    if (result.rows.length === 0)
      return res.status(404).json({ error: 'Product not found.' });
    await logQuery(query, 'UPDATE');
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /products/:id
app.delete('/products/:id', authenticate, async (req, res) => {
  const { id } = req.params;
  const query = `DELETE FROM products WHERE id=${id}`;
  try {
    const result = await pool.query(
      'DELETE FROM products WHERE id=$1 RETURNING *', [id]
    );
    if (result.rows.length === 0)
      return res.status(404).json({ error: 'Product not found.' });
    await logQuery(query, 'DELETE');
    res.json({ message: 'Product deleted.', deleted: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /customers
app.get('/customers', authenticate, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM customers ORDER BY id ASC');
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /customers
app.post('/customers', authenticate, async (req, res) => {
  const { name, email, phone } = req.body;
  if (!name || !email)
    return res.status(400).json({ error: 'name and email are required.' });

  const query = `INSERT INTO customers (name, email, phone) VALUES ('${name}', '${email}', '${phone}') RETURNING *`;
  try {
    const result = await pool.query(
      'INSERT INTO customers (name, email, phone) VALUES ($1, $2, $3) RETURNING *',
      [name, email, phone || null]
    );
    await logQuery(query, 'INSERT');
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ error: 'Email already exists.' });
    res.status(500).json({ error: err.message });
  }
});

// PUT /customers/:id
app.put('/customers/:id', authenticate, async (req, res) => {
  const { id } = req.params;
  const { name, email, phone } = req.body;
  const query = `UPDATE customers SET name='${name}', email='${email}', phone='${phone}' WHERE id=${id}`;
  try {
    const result = await pool.query(
      'UPDATE customers SET name=$1, email=$2, phone=$3 WHERE id=$4 RETURNING *',
      [name, email, phone || null, id]
    );
    if (result.rows.length === 0)
      return res.status(404).json({ error: 'Customer not found.' });
    await logQuery(query, 'UPDATE');
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /customers/:id
app.delete('/customers/:id', authenticate, async (req, res) => {
  const { id } = req.params;
  const query = `DELETE FROM customers WHERE id=${id}`;
  try {
    const result = await pool.query(
      'DELETE FROM customers WHERE id=$1 RETURNING *', [id]
    );
    if (result.rows.length === 0)
      return res.status(404).json({ error: 'Customer not found.' });
    await logQuery(query, 'DELETE');
    res.json({ message: 'Customer deleted.', deleted: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /orders
app.get('/orders', authenticate, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT o.order_id, o.quantity, o.payment_method, o.status, o.created_at,
             c.name AS customer_name, c.email AS customer_email,
             p.name AS product_name, p.price AS product_price,
             pay.payment_status,
             d.delivery_status, d.dispatched
      FROM orders o
      LEFT JOIN customers c ON o.customer_id = c.id
      LEFT JOIN products p ON o.product_id = p.id
      LEFT JOIN payments pay ON o.order_id = pay.order_id
      LEFT JOIN delivery d ON o.order_id = d.order_id
      ORDER BY o.order_id DESC
    `);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /orders
app.post('/orders', authenticate, async (req, res) => {
  const { customer_id, product_id, quantity, payment_method } = req.body;
  if (!customer_id || !product_id || !quantity || !payment_method)
    return res.status(400).json({ error: 'All fields required.' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Check stock
    const productRes = await client.query('SELECT * FROM products WHERE id=$1', [product_id]);
    if (productRes.rows.length === 0) throw new Error('Product not found.');
    if (productRes.rows[0].stock < quantity) throw new Error('Insufficient stock.');

    // Create order
    const orderQuery = `INSERT INTO orders (customer_id, product_id, quantity, payment_method) VALUES (${customer_id}, ${product_id}, ${quantity}, '${payment_method}') RETURNING *`;
    const orderRes = await client.query(
      'INSERT INTO orders (customer_id, product_id, quantity, payment_method) VALUES ($1,$2,$3,$4) RETURNING *',
      [customer_id, product_id, quantity, payment_method]
    );
    const order = orderRes.rows[0];

    // Create payment record
    await client.query(
      'INSERT INTO payments (order_id, payment_status) VALUES ($1, $2)',
      [order.order_id, 'unpaid']
    );

    // Create delivery record
    await client.query(
      'INSERT INTO delivery (order_id, delivery_status, dispatched) VALUES ($1, $2, $3)',
      [order.order_id, 'pending', false]
    );

    // Deduct stock
    await client.query(
      'UPDATE products SET stock = stock - $1 WHERE id = $2',
      [quantity, product_id]
    );

    await client.query('COMMIT');
    await logQuery(orderQuery, 'INSERT');
    res.status(201).json({ message: 'Order created.', order });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// PUT /payments/:order_id
app.put('/payments/:order_id', authenticate, async (req, res) => {
  const { order_id } = req.params;
  const { payment_status } = req.body;
  const query = `UPDATE payments SET payment_status='${payment_status}', updated_at=NOW() WHERE order_id=${order_id}`;
  try {
    const result = await pool.query(
      'UPDATE payments SET payment_status=$1, updated_at=NOW() WHERE order_id=$2 RETURNING *',
      [payment_status, order_id]
    );
    if (result.rows.length === 0)
      return res.status(404).json({ error: 'Payment not found.' });
    await logQuery(query, 'UPDATE');
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /delivery/:order_id
app.put('/delivery/:order_id', authenticate, async (req, res) => {
  const { order_id } = req.params;
  const { delivery_status, dispatched } = req.body;
  const query = `UPDATE delivery SET delivery_status='${delivery_status}', dispatched=${dispatched}, updated_at=NOW() WHERE order_id=${order_id}`;
  try {
    const result = await pool.query(
      'UPDATE delivery SET delivery_status=$1, dispatched=$2, updated_at=NOW() WHERE order_id=$3 RETURNING *',
      [delivery_status, dispatched, order_id]
    );
    if (result.rows.length === 0)
      return res.status(404).json({ error: 'Delivery record not found.' });
    await logQuery(query, 'UPDATE');
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /query-history
app.get('/query-history', authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM query_history ORDER BY timestamp DESC LIMIT 200'
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Serve frontend ────────────────────────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ─── Start Server ─────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
});