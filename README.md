# 🛒 Order Management System — Admin Panel

A full-stack admin panel for order management with Node.js, Express, PostgreSQL, and a brutalist dark UI.

---

## 📁 Project Structure

```
order-management/
├── server.js           ← Express backend (all API routes)
├── schema.sql          ← PostgreSQL schema + seed data
├── package.json        ← Dependencies
├── .env.example        ← Environment variable template
└── public/
    └── index.html      ← Complete frontend (HTML/CSS/JS)
```

---

## ⚡ Quick Setup

### 1. Prerequisites
- Node.js v18+
- PostgreSQL v14+

### 2. Create the Database

```bash
# Log in to PostgreSQL
psql -U postgres

# Create the database
CREATE DATABASE order_management;
\q

# Import the schema
psql -U postgres -d order_management -f schema.sql
```

### 3. Configure Environment

```bash
cp .env.example .env
```

Edit `.env`:
```
DB_HOST=localhost
DB_PORT=5432
DB_NAME=order_management
DB_USER=postgres
DB_PASSWORD=your_actual_password

JWT_SECRET=change_this_to_a_long_random_string
PORT=3000
```

### 4. Install Dependencies

```bash
npm install
```

### 5. Start the Server

```bash
# Production
npm start

# Development (with auto-reload)
npm run dev
```

### 6. Open the App

Navigate to: **http://localhost:3000**

**Default credentials:**
- Username: `admin`
- Password: `admin123`

---

## 🔐 Changing the Admin Password

To set a new password, generate a bcrypt hash:

```js
// Run: node -e "..."
node -e "const b=require('bcrypt'); b.hash('YOUR_NEW_PASS',10).then(h=>console.log(h))"
```

Then update in the DB:
```sql
UPDATE admin_users SET password_hash='<generated_hash>' WHERE username='admin';
```

---

## 📡 API Endpoints

| Method | Endpoint              | Description                    |
|--------|-----------------------|--------------------------------|
| POST   | /login                | Admin login → returns JWT      |
| GET    | /products             | List all products              |
| POST   | /products             | Add a product                  |
| PUT    | /products/:id         | Update a product               |
| DELETE | /products/:id         | Delete a product               |
| GET    | /customers            | List all customers             |
| POST   | /customers            | Add a customer                 |
| PUT    | /customers/:id        | Update a customer              |
| DELETE | /customers/:id        | Delete a customer              |
| GET    | /orders               | List all orders (with joins)   |
| POST   | /orders               | Create new order               |
| PUT    | /payments/:order_id   | Update payment status          |
| PUT    | /delivery/:order_id   | Update delivery status         |
| GET    | /query-history        | Get SQL audit log              |

> All endpoints except `/login` require `Authorization: Bearer <token>` header.

---

## 🗄️ Database Schema

| Table         | Columns                                                    |
|---------------|------------------------------------------------------------|
| admin_users   | id, username, password_hash                                |
| products      | id, name, price, stock                                     |
| customers     | id, name, email, phone                                     |
| orders        | order_id, customer_id, product_id, quantity, payment_method, status |
| payments      | payment_id, order_id, payment_status                       |
| delivery      | delivery_id, order_id, delivery_status, dispatched         |
| query_history | query_id, query_text, operation_type, timestamp            |

---

## ✨ Features

- **JWT Authentication** — 8-hour sessions, auto-logout on expiry
- **Full CRUD** — Products & Customers with inline editing
- **Order Creation** — Auto-generates payment & delivery records, deducts stock
- **Transaction Safety** — Orders use PostgreSQL transactions with ROLLBACK on failure
- **Audit Log** — Every INSERT/UPDATE/DELETE is logged to `query_history`
- **Dashboard Stats** — Live counts for products, customers, orders, pending deliveries
- **Payment Management** — Toggle paid/unpaid per order
- **Delivery Tracking** — Set status (pending/shipped/delivered) + dispatch toggle
