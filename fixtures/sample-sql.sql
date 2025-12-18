-- Sample SQL queries with various patterns for testing the analyzer.
-- This file intentionally contains anti-patterns for testing purposes.

-- Anti-pattern: SELECT *
SELECT * FROM users WHERE active = 1;

-- Anti-pattern: Missing WHERE clause
SELECT id, name, email FROM customers;

-- Anti-pattern: CROSS JOIN creates cartesian product
SELECT 
    p.product_name,
    c.category_name
FROM products p
CROSS JOIN categories c;

-- Anti-pattern: Nested subqueries instead of CTEs
SELECT 
    u.id,
    u.name,
    order_summary.total_orders,
    order_summary.total_amount
FROM users u
JOIN (
    SELECT 
        user_id,
        COUNT(*) as total_orders,
        SUM(amount) as total_amount
    FROM (
        SELECT 
            o.user_id,
            o.id,
            o.amount
        FROM orders o
        WHERE o.status = 'completed'
    ) completed_orders
    GROUP BY user_id
) order_summary ON u.id = order_summary.user_id;

-- Anti-pattern: OR in JOIN condition
SELECT *
FROM orders o
JOIN customers c ON o.customer_id = c.id OR o.email = c.email;

-- Anti-pattern: Function on indexed column in WHERE
SELECT id, name
FROM users
WHERE UPPER(email) = 'ADMIN@EXAMPLE.COM';

-- Anti-pattern: NOT IN with potentially NULL values
SELECT * 
FROM products
WHERE category_id NOT IN (
    SELECT id FROM deprecated_categories
);

-- Anti-pattern: ORDER BY without LIMIT
SELECT id, name, created_at
FROM users
ORDER BY created_at DESC;

-- Anti-pattern: LIKE with leading wildcard
SELECT * 
FROM products
WHERE name LIKE '%phone%';

-- Anti-pattern: DISTINCT on large result set
SELECT DISTINCT customer_id, product_id
FROM order_items;

-- Anti-pattern: UNION instead of UNION ALL (when duplicates don't matter)
SELECT id, name FROM active_products
UNION
SELECT id, name FROM featured_products;

-- Good example: Well-structured query with CTE
WITH monthly_sales AS (
    SELECT 
        DATE_TRUNC('month', order_date) as month,
        SUM(amount) as total_amount,
        COUNT(*) as order_count
    FROM orders
    WHERE status = 'completed'
      AND order_date >= '2024-01-01'
    GROUP BY DATE_TRUNC('month', order_date)
),
ranked_months AS (
    SELECT 
        month,
        total_amount,
        order_count,
        ROW_NUMBER() OVER (ORDER BY total_amount DESC) as rank
    FROM monthly_sales
)
SELECT month, total_amount, order_count
FROM ranked_months
WHERE rank <= 12
ORDER BY month
LIMIT 12;

-- Anti-pattern: Multiple correlated subqueries
SELECT 
    u.id,
    u.name,
    (SELECT COUNT(*) FROM orders WHERE user_id = u.id) as order_count,
    (SELECT SUM(amount) FROM orders WHERE user_id = u.id) as total_spent,
    (SELECT MAX(order_date) FROM orders WHERE user_id = u.id) as last_order,
    (SELECT MIN(order_date) FROM orders WHERE user_id = u.id) as first_order
FROM users u
WHERE u.active = 1;

-- Good example: Using UNION ALL when duplicates are acceptable
SELECT id, 'order' as type, amount
FROM orders
WHERE status = 'pending'
UNION ALL
SELECT id, 'refund' as type, -amount
FROM refunds
WHERE status = 'pending';

-- Anti-pattern: Implicit type conversion
SELECT *
FROM products
WHERE price = '100';

-- Good example: Proper JOIN with indexed columns and LIMIT
SELECT 
    u.id,
    u.name,
    COUNT(o.id) as order_count
FROM users u
LEFT JOIN orders o ON u.id = o.user_id
WHERE u.created_at >= '2024-01-01'
GROUP BY u.id, u.name
ORDER BY order_count DESC
LIMIT 100;
