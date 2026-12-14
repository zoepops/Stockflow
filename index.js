import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import { pool, initialiseDatabase } from './config/db.js'
import productsRouter from './routes/products.js'
import categoriesRouter from './routes/categories.js'
import salesRouter from './routes/sales.js'
import stockMovementsRouter from './routes/stockMovements.js'
dotenv.config()
const app=express()
app.use(cors({origin:process.env.CLIENT_ORIGIN?.split(',')||'http://localhost:5173'}))
app.use(express.json({limit:'1mb'}))
app.get('/api/health',(req,res)=>res.json({status:'ok',service:'StockFlow API'}))
app.get('/api/dashboard',async(req,res,next)=>{try{const [[products]]=await pool.query('SELECT COUNT(*) AS total_products,COALESCE(SUM(quantity),0) AS total_units,SUM(CASE WHEN quantity>0 AND quantity<=reorder_level THEN 1 ELSE 0 END) AS low_stock,SUM(CASE WHEN quantity=0 THEN 1 ELSE 0 END) AS out_of_stock FROM products');const [[sales]]=await pool.query('SELECT COUNT(*) AS transactions,COALESCE(SUM(total),0) AS revenue FROM sales WHERE DATE(created_at)=CURDATE()');res.json({...products,...sales})}catch(e){next(e)}})
app.use('/api/products',productsRouter)
app.use('/api/categories',categoriesRouter)
app.use('/api/sales',salesRouter)
app.use('/api/stock-movements',stockMovementsRouter)
app.use((req,res)=>res.status(404).json({message:'API endpoint not found.'}))
app.use((err,req,res,next)=>{console.error(err);res.status(500).json({message:'Something went wrong on the server.'})})
const port=Number(process.env.PORT||5000)
try{await initialiseDatabase();app.listen(port,()=>console.log(`StockFlow API running at http://localhost:${port}`))}catch(error){console.error('Could not connect to MySQL. Check your server/.env and ensure MySQL is running.');console.error(error.message);process.exit(1)}
