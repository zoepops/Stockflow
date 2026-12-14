import { useEffect, useMemo, useState } from 'react'
import { api, money } from './api'

const initialProducts = [
  { id: 1, name: 'Premium Long Grain Rice', sku: 'STK-001', category: 'Groceries', price: 8500, quantity: 20, reorder_level: 5 },
  { id: 2, name: 'Laundry Detergent', sku: 'STK-002', category: 'Household', price: 1200, quantity: 3, reorder_level: 5 },
  { id: 3, name: 'Vegetable Oil 1L', sku: 'STK-003', category: 'Groceries', price: 2800, quantity: 14, reorder_level: 5 },
  { id: 4, name: 'Bathing Soap', sku: 'STK-004', category: 'Personal Care', price: 950, quantity: 0, reorder_level: 5 },
]
const starterSales = [
  { id: 1001, product_id: 1, product_name: 'Premium Long Grain Rice', quantity: 2, unit_price: 8500, total: 17000, created_at: new Date(Date.now() - 86400000).toISOString() },
  { id: 1002, product_id: 3, product_name: 'Vegetable Oil 1L', quantity: 1, unit_price: 2800, total: 2800, created_at: new Date().toISOString() },
]
const navItems = [ ['overview','▦','Overview'], ['products','□','Products'], ['sales','↗','Sales'], ['inventory','▤','Inventory'] ]
const blankProduct = { name:'', sku:'', category:'', price:'', quantity:'', reorder_level:5 }

export default function App() {
  const [page, setPage] = useState('overview')
  const [products, setProducts] = useState(() => JSON.parse(localStorage.getItem('sf-products') || 'null') || initialProducts)
  const [sales, setSales] = useState(() => JSON.parse(localStorage.getItem('sf-sales') || 'null') || starterSales)
  const [movements, setMovements] = useState(() => JSON.parse(localStorage.getItem('sf-movements') || '[]'))
  const [categories, setCategories] = useState(['Groceries','Household','Personal Care','Beverages','Electronics'])
  const [connected, setConnected] = useState(false)
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('All categories')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [productModal, setProductModal] = useState(false)
  const [categoryModal, setCategoryModal] = useState(false)
  const [saleModal, setSaleModal] = useState(false)
  const [stockModal, setStockModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [productForm, setProductForm] = useState(blankProduct)
  const [categoryName, setCategoryName] = useState('')
  const [saleForm, setSaleForm] = useState({ product_id:'', quantity:1, payment_method:'Cash', customer_name:'' })
  const [stockForm, setStockForm] = useState({ product_id:'', type:'IN', quantity:1, note:'' })
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    localStorage.setItem('sf-products', JSON.stringify(products))
    localStorage.setItem('sf-sales', JSON.stringify(sales))
    localStorage.setItem('sf-movements', JSON.stringify(movements))
  }, [products, sales, movements])

  useEffect(() => {
    let active = true
    api.health().then(() => {
      if (!active) return
      setConnected(true)
      return Promise.all([api.products(), api.sales(), api.categories(), api.movements()])
    }).then((result) => {
      if (!active || !result) return
      setProducts(result[0]); setSales(result[1]); setCategories(result[2].map(c => typeof c === 'string' ? c : c.name)); setMovements(result[3])
    }).catch(() => { if (active) setConnected(false) })
    return () => { active = false }
  }, [])

  const today = new Date().toISOString().slice(0,10)
  const filteredSales = useMemo(() => sales.filter(s => {
    const day = new Date(s.created_at || s.date).toISOString().slice(0,10)
    return (!dateFrom || day >= dateFrom) && (!dateTo || day <= dateTo)
  }), [sales,dateFrom,dateTo])
  const revenue = filteredSales.reduce((sum,s) => sum + Number(s.total || 0),0)
  const totalUnits = products.reduce((sum,p) => sum + Number(p.quantity || 0),0)
  const lowStock = products.filter(p => Number(p.quantity) > 0 && Number(p.quantity) <= Number(p.reorder_level ?? 5)).length
  const outOfStock = products.filter(p => Number(p.quantity) === 0).length
  const filteredProducts = products.filter(p => `${p.name} ${p.sku || ''}`.toLowerCase().includes(search.toLowerCase()) && (categoryFilter === 'All categories' || p.category === categoryFilter))
  const showNotice = (message) => { setNotice(message); window.setTimeout(() => setNotice(''), 3200) }
  const refreshFromServer = async () => {
    if (!connected) return
    const [p,s,c,m] = await Promise.all([api.products(),api.sales(),api.categories(),api.movements()])
    setProducts(p); setSales(s); setCategories(c.map(x => typeof x === 'string' ? x : x.name)); setMovements(m)
  }
  const saveProduct = async (e) => {
    e.preventDefault(); setBusy(true)
    const payload = { ...productForm, price:Number(productForm.price), quantity:Number(productForm.quantity), reorder_level:Number(productForm.reorder_level) }
    try {
      if (connected) {
        if (editing) await api.updateProduct(editing.id,payload); else await api.createProduct(payload)
        await refreshFromServer()
      } else if (editing) setProducts(old => old.map(p => p.id === editing.id ? {...payload,id:editing.id} : p))
      else setProducts(old => [{...payload,id:Date.now()},...old])
      setProductModal(false); setEditing(null); setProductForm(blankProduct); showNotice(editing ? 'Product updated successfully' : 'Product added successfully')
    } catch(err) { showNotice(err.message) } finally { setBusy(false) }
  }
  const openEdit = (p) => { setEditing(p); setProductForm({ name:p.name,sku:p.sku || '',category:p.category,price:p.price,quantity:p.quantity,reorder_level:p.reorder_level ?? 5 }); setProductModal(true) }
  const deleteProduct = async (p) => {
    if (!window.confirm(`Delete ${p.name}?`)) return
    try { if (connected) await api.deleteProduct(p.id); setProducts(old => old.filter(x => x.id !== p.id)); showNotice('Product deleted') }
    catch(err) { showNotice(err.message) }
  }
  const recordSale = async (e) => {
    e.preventDefault(); const p = products.find(x => String(x.id) === String(saleForm.product_id)); const qty = Number(saleForm.quantity)
    if (!p || qty < 1 || qty > Number(p.quantity)) { showNotice(`Please enter a valid quantity. Available: ${p?.quantity ?? 0}`); return }
    setBusy(true)
    try {
      if (connected) { await api.createSale({ ...saleForm, product_id:p.id, quantity:qty }); await refreshFromServer() }
      else { const sale = { id:Date.now(), product_id:p.id, product_name:p.name, name:p.name, quantity:qty, unit_price:Number(p.price), total:Number(p.price)*qty, payment_method:saleForm.payment_method, customer_name:saleForm.customer_name, created_at:new Date().toISOString() }; setProducts(old => old.map(x => x.id === p.id ? {...x,quantity:x.quantity-qty} : x)); setSales(old => [sale,...old]); setMovements(old => [{id:Date.now(),product_name:p.name,type:'OUT',quantity:qty,note:'Sale recorded',created_at:new Date().toISOString()},...old]) }
      setSaleModal(false); setSaleForm({product_id:'',quantity:1,payment_method:'Cash',customer_name:''}); showNotice('Sale recorded and stock updated')
    } catch(err) { showNotice(err.message) } finally { setBusy(false) }
  }
  const adjustStock = async (e) => {
    e.preventDefault(); const p = products.find(x => String(x.id) === String(stockForm.product_id)); const qty = Number(stockForm.quantity)
    if (!p || qty < 1 || (stockForm.type === 'OUT' && qty > p.quantity)) { showNotice('Check the product and quantity'); return }
    try {
      if (connected) { await api.adjustStock({...stockForm,product_id:p.id,quantity:qty}); await refreshFromServer() }
      else { setProducts(old => old.map(x => x.id === p.id ? {...x,quantity:x.quantity+(stockForm.type === 'IN' ? qty : -qty)} : x)); setMovements(old => [{id:Date.now(),product_name:p.name,type:stockForm.type,quantity:qty,note:stockForm.note || 'Manual adjustment',created_at:new Date().toISOString()},...old]) }
      setStockModal(false); setStockForm({product_id:'',type:'IN',quantity:1,note:''}); showNotice('Stock movement saved')
    } catch(err) { showNotice(err.message) }
  }
  const addCategory = async (e) => { e.preventDefault(); const name=categoryName.trim(); if (!name) return; try { if(connected) await api.createCategory({name}); setCategories(old => [...new Set([...old,name])]); setCategoryName(''); setCategoryModal(false); showNotice('Category added') } catch(err) { showNotice(err.message) } }
  const fmtDate = (d) => d ? new Date(d).toLocaleString('en-NG',{dateStyle:'medium',timeStyle:'short'}) : '—'

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">S</div><div><strong>stockflow</strong><small>INVENTORY MANAGER</small></div></div>
      <div className="workspace-label">WORKSPACE</div>
      <nav>{navItems.map(([id,icon,label]) => <button key={id} className={`nav-link ${page===id?'active':''}`} onClick={()=>setPage(id)}><span className="nav-icon">{icon}</span>{label}{id==='products' && <span className="nav-count">{products.length}</span>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="help-card"><span className="help-icon">✦</span><strong>Need a hand?</strong><p>Keep your stock and sales organised in one place.</p></div><div className="profile"><div className="avatar">A</div><div><strong>Admin User</strong><small>Business owner</small></div><span className="profile-dots">•••</span></div></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div className="breadcrumb">Workspace <span>/</span> <strong>{navItems.find(n=>n[0]===page)?.[2]}</strong></div><div className="top-actions"><span className={`connection ${connected?'online':'offline'}`}><i/> {connected?'Backend connected':'Local preview'}</span><button className="icon-button" title="Notifications">♧</button><div className="top-avatar">A</div></div></header>
      <div className="page-content">
        <div className="welcome-row"><div><div className="eyebrow">YOUR BUSINESS AT A GLANCE</div><h1>{page==='overview'?'Good day, Admin':navItems.find(n=>n[0]===page)?.[2]}</h1><p className="page-subtitle">{page==='overview'?'Here is what is happening with your business today.':'Manage and keep track of your business '+(page==='products'?'products.':page==='sales'?'sales activity.':'stock levels.')}</p></div><div className="date-chip">▦ &nbsp; {new Date().toLocaleDateString('en-NG',{weekday:'short',day:'numeric',month:'short',year:'numeric'})}</div></div>
        {page==='overview' && <>
          <div className="stats-grid">
            <Stat label="Total products" value={products.length} icon="□" tone="purple" note="Products in catalogue"/>
            <Stat label="Units in stock" value={totalUnits.toLocaleString()} icon="▤" tone="blue" note="Across all products"/>
            <Stat label="Low stock alerts" value={lowStock+outOfStock} icon="⚑" tone="orange" note={`${outOfStock} products out of stock`}/>
            <Stat label="Sales revenue" value={money(revenue)} icon="↗" tone="green" note="For selected period"/>
          </div>
          <section className="panel sales-panel"><div className="panel-heading"><div><h2>Sales overview</h2><p>Track your revenue for a selected period</p></div><div className="date-filters"><label>From<input type="date" value={dateFrom} onChange={e=>setDateFrom(e.target.value)}/></label><label>To<input type="date" value={dateTo} onChange={e=>setDateTo(e.target.value)}/></label><button className="text-button" onClick={()=>{setDateFrom('');setDateTo('')}}>Reset</button></div></div><div className="revenue-highlight"><div><span>Total revenue</span><strong>{money(revenue)}</strong></div><div className="revenue-caption"><span className="trend-icon">↗</span><span>{filteredSales.length} transactions<br/><small>within selected period</small></span></div></div><div className="chart-area"><div className="chart-y-labels"><span>₦{Math.round(Math.max(revenue,1)/1000).toLocaleString()}k</span><span>₦{Math.round(Math.max(revenue,1)*.66/1000).toLocaleString()}k</span><span>₦{Math.round(Math.max(revenue,1)*.33/1000).toLocaleString()}k</span><span>₦0</span></div><div className="chart-bars">{lastSevenDays(sales).map(day=><div className="bar-column" key={day.label}><div className="bar-track"><div className="bar-fill" style={{height:`${day.value/Math.max(1,...lastSevenDays(sales).map(x=>x.value))*100}%`}} title={money(day.value)}/></div><small>{day.label}</small></div>)}</div></div></section>
          <div className="dashboard-bottom"><section className="panel"><div className="panel-heading"><div><h2>Recent sales</h2><p>Your latest transactions</p></div><button className="text-button" onClick={()=>setPage('sales')}>View all →</button></div><SalesTable sales={sales.slice(0,5)} fmtDate={fmtDate}/></section><section className="panel"><div className="panel-heading"><div><h2>Stock alerts</h2><p>Products that need attention</p></div><button className="text-button" onClick={()=>setPage('inventory')}>View inventory →</button></div>{products.filter(p=>p.quantity<=p.reorder_level).slice(0,5).length ? products.filter(p=>p.quantity<=p.reorder_level).slice(0,5).map(p=><div className="alert-row" key={p.id}><div className="product-mini">{p.name.slice(0,1).toUpperCase()}</div><div className="alert-info"><strong>{p.name}</strong><small>{p.category}</small></div><span className={`stock-pill ${p.quantity===0?'out':'low'}`}>{p.quantity===0?'Out of stock':`${p.quantity} left`}</span></div>) : <div className="empty-state compact">All products are sufficiently stocked.</div>}</section></div>
        </>}
        {page==='products' && <section className="panel page-panel"><div className="panel-heading"><div><h2>Product catalogue</h2><p>Manage your products, prices and categories.</p></div><div className="button-row"><button className="btn btn-light" onClick={()=>setCategoryModal(true)}>＋ Category</button><button className="btn btn-primary" onClick={()=>{setEditing(null);setProductForm(blankProduct);setProductModal(true)}}>＋ Add product</button></div></div><div className="toolbar"><div className="search-box"><span>⌕</span><input placeholder="Search products or SKU..." value={search} onChange={e=>setSearch(e.target.value)}/></div><select value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)}><option>All categories</option>{categories.map(c=><option key={c}>{c}</option>)}</select></div><ProductTable products={filteredProducts} onEdit={openEdit} onDelete={deleteProduct}/></section>}
        {page==='sales' && <section className="panel page-panel"><div className="panel-heading"><div><h2>Sales transactions</h2><p>Review and filter your recorded sales.</p></div><button className="btn btn-primary" onClick={()=>setSaleModal(true)}>＋ Record sale</button></div><div className="sales-summary"><div><small>Filtered revenue</small><strong>{money(revenue)}</strong></div><div><small>Transactions</small><strong>{filteredSales.length}</strong></div><div><small>Units sold</small><strong>{filteredSales.reduce((n,s)=>n+Number(s.quantity),0)}</strong></div></div><div className="toolbar date-toolbar"><label>From <input type="date" value={dateFrom} onChange={e=>setDateFrom(e.target.value)}/></label><label>To <input type="date" value={dateTo} onChange={e=>setDateTo(e.target.value)}/></label><button className="text-button" onClick={()=>{setDateFrom('');setDateTo('')}}>Clear dates</button></div><SalesTable sales={filteredSales} fmtDate={fmtDate}/></section>}
        {page==='inventory' && <><div className="inventory-actions"><div className="inventory-stat"><span>Inventory value</span><strong>{money(products.reduce((n,p)=>n+Number(p.price)*Number(p.quantity),0))}</strong></div><button className="btn btn-primary" onClick={()=>setStockModal(true)}>＋ Adjust stock</button></div><section className="panel page-panel"><div className="panel-heading"><div><h2>Stock levels</h2><p>Monitor quantities and stock movement history.</p></div></div><ProductTable products={products} inventory onEdit={openEdit} onDelete={deleteProduct}/></section><section className="panel page-panel movement-panel"><div className="panel-heading"><div><h2>Stock movement history</h2><p>Every recorded stock addition and reduction.</p></div></div><div className="table-wrap"><table><thead><tr><th>Product</th><th>Movement</th><th>Quantity</th><th>Note</th><th>Date</th></tr></thead><tbody>{movements.length?movements.map(m=><tr key={m.id}><td className="cell-strong">{m.product_name || m.name}</td><td><span className={`movement-tag ${m.type==='IN'?'in':'out'}`}>{m.type==='IN'?'Stock in':'Stock out'}</span></td><td>{m.quantity}</td><td>{m.note || '—'}</td><td>{fmtDate(m.created_at || m.date)}</td></tr>):<tr><td colSpan="5"><div className="empty-state">No stock movements recorded yet.</div></td></tr>}</tbody></table></div></section></>}
      </div>
      <footer className="footer">© {new Date().getFullYear()} StockFlow <span>Inventory &amp; Sales Management</span></footer>
    </main>
    {notice && <div className="toast">✓ &nbsp;{notice}</div>}
    {productModal && <Modal title={editing?'Edit product':'Add new product'} subtitle="Enter the product details below." onClose={()=>setProductModal(false)}><form onSubmit={saveProduct} className="modal-form"><label>Product name<input required value={productForm.name} onChange={e=>setProductForm({...productForm,name:e.target.value})} placeholder="e.g. Premium Rice"/></label><div className="form-grid"><label>SKU / Code<input value={productForm.sku} onChange={e=>setProductForm({...productForm,sku:e.target.value})} placeholder="e.g. STK-005"/></label><label>Category<select required value={productForm.category} onChange={e=>setProductForm({...productForm,category:e.target.value})}><option value="">Select category</option>{categories.map(c=><option key={c}>{c}</option>)}</select></label><label>Selling price (₦)<input required type="number" min="0" step="0.01" value={productForm.price} onChange={e=>setProductForm({...productForm,price:e.target.value})}/></label><label>Opening quantity<input required type="number" min="0" value={productForm.quantity} onChange={e=>setProductForm({...productForm,quantity:e.target.value})}/></label><label>Low-stock threshold<input required type="number" min="0" value={productForm.reorder_level} onChange={e=>setProductForm({...productForm,reorder_level:e.target.value})}/></label></div><div className="modal-actions"><button type="button" className="btn btn-light" onClick={()=>setProductModal(false)}>Cancel</button><button disabled={busy} className="btn btn-primary">{busy?'Saving...':editing?'Save changes':'Add product'}</button></div></form></Modal>}
    {categoryModal && <Modal title="Add category" subtitle="Create a category to organise your products." onClose={()=>setCategoryModal(false)}><form onSubmit={addCategory} className="modal-form"><label>Category name<input autoFocus required value={categoryName} onChange={e=>setCategoryName(e.target.value)} placeholder="e.g. Stationery"/></label><div className="modal-actions"><button type="button" className="btn btn-light" onClick={()=>setCategoryModal(false)}>Cancel</button><button className="btn btn-primary">Add category</button></div></form></Modal>}
    {saleModal && <Modal title="Record a sale" subtitle="Choose a product and enter the quantity sold." onClose={()=>setSaleModal(false)}><form onSubmit={recordSale} className="modal-form"><label>Product<select required value={saleForm.product_id} onChange={e=>setSaleForm({...saleForm,product_id:e.target.value})}><option value="">Select a product</option>{products.filter(p=>p.quantity>0).map(p=><option value={p.id} key={p.id}>{p.name} — {p.quantity} available ({money(p.price)})</option>)}</select></label><div className="form-grid"><label>Quantity sold<input required type="number" min="1" max={products.find(p=>String(p.id)===String(saleForm.product_id))?.quantity || 1} value={saleForm.quantity} onChange={e=>setSaleForm({...saleForm,quantity:e.target.value})}/></label><label>Payment method<select value={saleForm.payment_method} onChange={e=>setSaleForm({...saleForm,payment_method:e.target.value})}><option>Cash</option><option>Transfer</option><option>POS</option><option>Other</option></select></label></div><label>Customer name (optional)<input value={saleForm.customer_name} onChange={e=>setSaleForm({...saleForm,customer_name:e.target.value})} placeholder="Customer name"/></label>{saleForm.product_id && <div className="total-preview"><span>Sale total</span><strong>{money((products.find(p=>String(p.id)===String(saleForm.product_id))?.price || 0)*Number(saleForm.quantity))}</strong></div>}<div className="modal-actions"><button type="button" className="btn btn-light" onClick={()=>setSaleModal(false)}>Cancel</button><button disabled={busy} className="btn btn-primary">{busy?'Recording...':'Complete sale'}</button></div></form></Modal>}
    {stockModal && <Modal title="Adjust stock" subtitle="Record stock received or a manual stock reduction." onClose={()=>setStockModal(false)}><form onSubmit={adjustStock} className="modal-form"><label>Product<select required value={stockForm.product_id} onChange={e=>setStockForm({...stockForm,product_id:e.target.value})}><option value="">Select product</option>{products.map(p=><option value={p.id} key={p.id}>{p.name} ({p.quantity} in stock)</option>)}</select></label><div className="form-grid"><label>Movement type<select value={stockForm.type} onChange={e=>setStockForm({...stockForm,type:e.target.value})}><option value="IN">Stock received (+)</option><option value="OUT">Stock removed (−)</option></select></label><label>Quantity<input required type="number" min="1" value={stockForm.quantity} onChange={e=>setStockForm({...stockForm,quantity:e.target.value})}/></label></div><label>Note<input value={stockForm.note} onChange={e=>setStockForm({...stockForm,note:e.target.value})} placeholder="e.g. New delivery received"/></label><div className="modal-actions"><button type="button" className="btn btn-light" onClick={()=>setStockModal(false)}>Cancel</button><button className="btn btn-primary">Save movement</button></div></form></Modal>}
  </div>
}

function Stat({label,value,icon,tone,note}) { return <div className="stat-card"><div className={`stat-icon ${tone}`}>{icon}</div><div className="stat-label">{label}</div><strong className="stat-value">{value}</strong><small>{note}</small></div> }
function ProductTable({products,onEdit,onDelete,inventory=false}) { return <div className="table-wrap"><table><thead><tr><th>Product</th><th>SKU</th><th>Category</th><th>Price</th><th>Quantity</th><th>Status</th><th>Actions</th></tr></thead><tbody>{products.length?products.map(p=><tr key={p.id}><td><div className="product-cell"><div className="product-mini">{p.name.slice(0,1).toUpperCase()}</div><strong>{p.name}</strong></div></td><td className="muted-cell">{p.sku || '—'}</td><td>{p.category}</td><td className="cell-strong">{money(p.price)}</td><td className="cell-strong">{p.quantity}</td><td><span className={`stock-pill ${p.quantity===0?'out':p.quantity<=Number(p.reorder_level??5)?'low':'healthy'}`}>{p.quantity===0?'Out of stock':p.quantity<=Number(p.reorder_level??5)?'Low stock':'In stock'}</span></td><td><div className="row-actions"><button onClick={()=>onEdit(p)} title="Edit">✎</button><button onClick={()=>onDelete(p)} title="Delete">×</button></div></td></tr>):<tr><td colSpan="7"><div className="empty-state">{inventory?'No products to display.':'No products found. Try another search.'}</div></td></tr>}</tbody></table></div> }
function SalesTable({sales,fmtDate}) { return <div className="table-wrap"><table><thead><tr><th>Transaction</th><th>Product</th><th>Quantity</th><th>Amount</th><th>Date</th></tr></thead><tbody>{sales.length?sales.map(s=><tr key={s.id}><td className="muted-cell">#{s.id}</td><td className="cell-strong">{s.product_name || s.name || 'Product'}</td><td>{s.quantity}</td><td className="cell-strong">{money(s.total)}</td><td className="muted-cell">{fmtDate(s.created_at || s.date)}</td></tr>):<tr><td colSpan="5"><div className="empty-state">No sales found for this period.</div></td></tr>}</tbody></table></div> }
function Modal({title,subtitle,onClose,children}) { return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><section className="modal"><div className="modal-heading"><div><h2>{title}</h2><p>{subtitle}</p></div><button className="close-button" onClick={onClose}>×</button></div>{children}</section></div> }
function lastSevenDays(sales) { return Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-(6-i));const key=d.toISOString().slice(0,10);return {label:d.toLocaleDateString('en-US',{weekday:'short'}),value:sales.filter(s=>new Date(s.created_at||s.date).toISOString().slice(0,10)===key).reduce((n,s)=>n+Number(s.total||0),0)}}) }
