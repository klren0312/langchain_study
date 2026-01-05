import { Pool, PoolConfig } from 'pg'
import axios from 'axios'
import dotenv from 'dotenv'
import * as fs from 'fs'
import * as path from 'path'
dotenv.config()

interface FoodItem {
  name: string
  image?: string
}

interface ProgressState {
  processed: string[]
  errors: { name: string; error: string }[]
  lastProcessed?: string
}

const PROGRESS_FILE = path.join(__dirname, '.genimage-progress.json')

console.log(process.env.DB_HOST)
const poolConfig: PoolConfig = {
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT as string),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
}

const pool = new Pool(poolConfig)

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function loadProgress(): ProgressState {
  try {
    if (fs.existsSync(PROGRESS_FILE)) {
      const data = fs.readFileSync(PROGRESS_FILE, 'utf-8')
      return JSON.parse(data)
    }
  } catch (error) {
    console.warn('Failed to load progress file:', error)
  }
  return { processed: [], errors: [] }
}

function saveProgress(progress: ProgressState): void {
  try {
    fs.writeFileSync(PROGRESS_FILE, JSON.stringify(progress, null, 2))
  } catch (error) {
    console.warn('Failed to save progress:', error)
  }
}

async function getFoodItems(): Promise<FoodItem[]> {
  const client = await pool.connect()
  try {
    const result = await client.query<FoodItem>(
      'SELECT name, image FROM food ORDER BY name'
    )
    return result.rows
  } finally {
    client.release()
  }
}

async function testConnection(): Promise<void> {
  const client = await pool.connect()
  try {
    await client.query('SELECT NOW()')
    console.log('Database connection successful')
  } finally {
    client.release()
  }
}

async function generateImage(
  name: string,
  retries = 3
): Promise<string | null> {
  let lastError: Error | null = null

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const data = JSON.stringify({
        model: 'Kwai-Kolors/Kolors',
        prompt: `高质量正式食材展示图片，${name}，严格符合该食材的生物学特征与外观质感，形态、颜色、纹理准确无误，采用居中或三分法经典构图，主体占据画面60-70%空间，背景简洁不抢镜，使用45°角柔光主光源搭配补光布光方案，呈现自然立体感，避免过曝或阴影死黑，细节达到8K分辨率级别清晰呈现，食材的肌理纹路、光泽质感清晰可见，可搭配素色陶瓷/玻璃容器或浅色木质台面作为基础场景，无花哨装饰元素。`,
        negative_prompt:
          '低质量，模糊，扭曲，错误主体，品种混淆，构图失衡，过曝，死黑阴影，花哨装饰，卡通风格，手绘风格，文字水印，杂乱背景，塑料质感，灰尘污渍，反光过强，色彩失真',
        image_size: '1024x1024',
        batch_size: 1,
        num_inference_steps: 25,
        guidance_scale: 7.5,
      })

      const config = {
        method: 'post' as const,
        maxBodyLength: Infinity,
        url: 'https://api.siliconflow.cn/v1/images/generations',
        headers: {
          Authorization: `Bearer ${process.env.SILICONFLOW_API_KEY}`,
          'Content-Type': 'application/json',
        },
        data,
        timeout: 60000,
      }

      const res = await axios.request(config)
      if (res.data.images && res.data.images.length > 0) {
        return res.data.images[0].url
      }
      return null
    } catch (error) {
      lastError = error as Error
      if (attempt < retries) {
        console.log(`  Retry ${attempt}/${retries} for ${name}...`)
        await sleep(5000)
      }
    }
  }

  console.error(
    `  Failed after ${retries} attempts for ${name}:`,
    lastError?.message
  )
  return null
}

async function downloadImageAsBase64(
  imageUrl: string,
  retries = 3
): Promise<string> {
  let lastError: Error | null = null

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const response = await axios.get(imageUrl, {
        responseType: 'arraybuffer',
        timeout: 30000,
      })
      const base64 = Buffer.from(response.data, 'binary').toString('base64')
      return base64
    } catch (error) {
      lastError = error as Error
      if (attempt < retries) {
        console.log(`  Retry ${attempt}/${retries} for download...`)
        await sleep(3000)
      }
    }
  }

  throw lastError || new Error('Failed to download image')
}

async function updateFoodImage(
  name: string,
  base64Image: string
): Promise<void> {
  const client = await pool.connect()
  try {
    await client.query('UPDATE food SET image = $1 WHERE name = $2', [
      base64Image,
      name,
    ])
  } finally {
    client.release()
  }
}

async function processFoodItem(
  food: FoodItem,
  progress: ProgressState
): Promise<boolean> {
  if (food.image) {
    console.log(`Skipping ${food.name} (image already exists)`)
    return false
  }

  if (progress.processed.includes(food.name)) {
    console.log(`Skipping ${food.name} (already processed)`)
    return false
  }

  console.log(`\nProcessing: ${food.name}`)
  console.log('Generating image...')

  const imageUrl = await generateImage(food.name)

  if (!imageUrl) {
    console.error(`Failed to generate image for: ${food.name}`)
    progress.errors.push({
      name: food.name,
      error: 'Failed to generate image',
    })
    return false
  }

  console.log('Downloading image and converting to base64...')
  const base64Image = await downloadImageAsBase64(imageUrl)

  console.log('Updating database...')
  await updateFoodImage(food.name, base64Image)

  progress.processed.push(food.name)
  progress.lastProcessed = food.name
  saveProgress(progress)

  console.log(`Successfully processed: ${food.name}`)
  return true
}

async function main(): Promise<void> {
  try {
    console.log('Testing database connection...')
    await testConnection()

    console.log('\nFetching all food items...')
    const foodItems = await getFoodItems()
    console.log(`Found ${foodItems.length} food items`)

    const progress = loadProgress()
    console.log(
      `\nProgress: ${progress.processed.length} already processed, ${progress.errors.length} errors`
    )

    let processedCount = 0
    let skippedCount = 0
    let errorCount = progress.errors.length

    for (const food of foodItems) {
      try {
        const processed = await processFoodItem(food, progress)
        if (processed) {
          processedCount++
        } else {
          skippedCount++
        }

        if (processed) {
          console.log(
            'Waiting 30 seconds before next request (IPM limit: 2)...'
          )
          await sleep(30000)
        }

        if (processedCount % 5 === 0) {
          console.log(`\n=== Progress Update ===`)
          console.log(`Processed: ${processedCount}/${foodItems.length}`)
          console.log(`Skipped: ${skippedCount}`)
          console.log(`Errors: ${errorCount}`)
        }
      } catch (error) {
        console.error(`Error processing ${food.name}:`, error)
        progress.errors.push({
          name: food.name,
          error: (error as Error).message,
        })
        saveProgress(progress)
        errorCount++
      }
    }

    console.log('\n=== Summary ===')
    console.log(`Total items: ${foodItems.length}`)
    console.log(`Processed: ${processedCount}`)
    console.log(`Skipped: ${skippedCount}`)
    console.log(`Errors: ${errorCount}`)

    if (errorCount > 0) {
      console.log('\nErrors:')
      progress.errors.forEach((err) => {
        console.log(`  - ${err.name}: ${err.error}`)
      })
    }
  } catch (error) {
    console.error('Error:', error)
    throw error
  } finally {
    await pool.end()
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error('Fatal error:', error)
    process.exit(1)
  })
}
