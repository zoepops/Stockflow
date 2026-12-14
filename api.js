const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'

async function request(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload.message || 'Request failed')
  return payload
}

export const api = {
  health: () => request('/health'),
  dashboard: () => request('/dashboard'),
  products: () => request('/products'),
  categories: () => request('/categories'),
  createProduct: (data) => request('/products', { method: 'POST', body: JSON.stringify(data) }),
  updateProduct: (id, data) => request(`/products/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteProduct: (id) => request(`/products/${id}`, { method: 'DELETE' }),
  createCategory: (data) => request('/categories', { method: 'POST', body: JSON.stringify(data) }),
  sales: (params = '') => request(`/sales${params}`),
  createSale: (data) => request('/sales', { method: 'POST', body: JSON.stringify(data) }),
  movements: () => request('/stock-movements'),
  adjustStock: (data) => request('/stock-movements', { method: 'POST', body: JSON.stringify(data) }),
}

export const money = (value) => `₦${Number(value || 0).toLocaleString('en-NG', { maximumFractionDigits: 2 })}`
