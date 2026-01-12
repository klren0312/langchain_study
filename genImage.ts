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
  cursorPosition: number
  totalProcessed: number
  totalItems?: number
}

const PROGRESS_FILE = path.join(__dirname, '.genimage-progress.json')
const IMAGES_DIR = path.join(__dirname, 'images')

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

function loadProgress(clearErrors: boolean = false): ProgressState {
  try {
    if (fs.existsSync(PROGRESS_FILE)) {
      const data = fs.readFileSync(PROGRESS_FILE, 'utf-8')
      const progress = JSON.parse(data)
      return {
        processed: progress.processed || [],
        errors: clearErrors ? [] : progress.errors || [],
        lastProcessed: progress.lastProcessed,
        cursorPosition: clearErrors ? 0 : progress.cursorPosition || 0,
        totalProcessed: clearErrors ? 0 : progress.totalProcessed || 0,
        totalItems: progress.totalItems,
      }
    }
  } catch (error) {
    console.warn('Failed to load progress file:', error)
  }
  return {
    processed: [],
    errors: [],
    cursorPosition: 0,
    totalProcessed: 0,
    totalItems: undefined,
  }
}

function saveProgress(progress: ProgressState): void {
  try {
    fs.writeFileSync(PROGRESS_FILE, JSON.stringify(progress, null, 2))
  } catch (error) {
    console.warn('Failed to save progress:', error)
  }
}

function ensureImagesDirExists(): void {
  if (!fs.existsSync(IMAGES_DIR)) {
    fs.mkdirSync(IMAGES_DIR, { recursive: true })
    console.log(`Created images directory: ${IMAGES_DIR}`)
  }
}

function base64ToFile(base64: string, filename: string): string {
  // 移除base64前缀（如果有）
  const base64Data = base64.replace(
    /^data:image\/(png|jpeg|jpg|gif);base64,/,
    ''
  )
  const buffer = Buffer.from(base64Data, 'base64')
  const filePath = path.join(IMAGES_DIR, filename)
  fs.writeFileSync(filePath, buffer)
  return filename
}

async function* getFoodItemsBatch(
  batchSize: number = 5,
  offset: number = 0
): AsyncGenerator<FoodItem[]> {
  const client = await pool.connect()
  try {
    while (true) {
      const result = await client.query<FoodItem>(
        'SELECT name, image FROM food ORDER BY name LIMIT $1 OFFSET $2',
        [batchSize, offset]
      )
      if (result.rows.length === 0) {
        break
      }
      yield result.rows
      offset += batchSize
    }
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

async function updateFoodImageFilename(
  name: string,
  filename: string
): Promise<void> {
  const client = await pool.connect()
  try {
    await client.query('UPDATE food SET image = $1 WHERE name = $2', [
      filename,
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
  // 只跳过已经是文件名的情况（长度小于100）
  if (food.image && food.image.length < 100) {
    console.log(`Skipping ${food.name} (already has filename)`)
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

  console.log(`Successfully processed: ${food.name}`)
  return true
}

async function processBase64ToFile(
  food: FoodItem,
  progress: ProgressState
): Promise<boolean> {
  if (!food.image || food.image.length < 100) {
    // 已经是文件名或者图片数据不完整
    console.log(
      `Skipping ${food.name} (already has filename or no base64 data)`
    )
    return false
  }

  if (progress.processed.includes(food.name)) {
    console.log(`Skipping ${food.name} (already processed)`)
    return false
  }

  console.log(`\nProcessing: ${food.name}`)
  console.log('Converting base64 to file...')

  try {
    // 生成唯一的文件名，替换斜杠和特殊字符
    const filename = `${food.name.replace(/[\s/\\:*?"<>|]/g, '_').toLowerCase()}_${Date.now()}.jpg`
    base64ToFile(food.image, filename)

    console.log('Updating database with filename...')
    await updateFoodImageFilename(food.name, filename)

    progress.processed.push(food.name)
    progress.lastProcessed = food.name

    console.log(`Successfully processed: ${food.name}`)
    return true
  } catch (error) {
    console.error(`Failed to process ${food.name}:`, error)
    progress.errors.push({
      name: food.name,
      error: (error as Error).message,
    })
    return false
  }
}

async function main(): Promise<void> {
  try {
    console.log('Testing database connection...')
    await testConnection()

    // 确保图片目录存在
    ensureImagesDirExists()

    console.log('\nFetching food items in batches...')
    // 加载现有进度，不清空错误数据
    const progress = loadProgress()
    console.log(
      `Progress: ${progress.processed.length} already processed, ${progress.errors.length} errors`
    )
    console.log(`Resuming from cursor position: ${progress.cursorPosition}`)

    // 获取总记录数
    const client = await pool.connect()
    let totalItems = 0
    try {
      const result = await client.query('SELECT COUNT(*) as count FROM food')
      totalItems = parseInt(result.rows[0].count)
      progress.totalItems = totalItems
      console.log(`Total food items in database: ${totalItems}`)
    } finally {
      client.release()
    }

    let processedCount = 0
    let skippedCount = 0
    let errorCount = progress.errors.length
    let totalCount = progress.totalProcessed
    let cursorPosition = progress.cursorPosition

    // 如果游标位置已超过总记录数，直接退出
    if (cursorPosition >= totalItems) {
      console.log('\nAll items already processed! Exiting.')
      return
    }

    for await (const batch of getFoodItemsBatch(5, cursorPosition)) {
      totalCount += batch.length
      console.log(
        `\nProcessing batch of ${batch.length} items (total: ${totalCount}, cursor: ${cursorPosition})`
      )

      for (const food of batch) {
        cursorPosition++
        try {
          // 处理base64转换为文件
          const processed = await processBase64ToFile(food, progress)
          if (processed) {
            processedCount++
          } else {
            skippedCount++
          }

          // 无论是否处理成功，都更新进度信息
          progress.cursorPosition = cursorPosition
          progress.totalProcessed = totalCount
          saveProgress(progress)

          // 如果已处理完所有记录，退出循环
          if (cursorPosition >= totalItems) {
            console.log('\nAll items processed! Exiting.')
            return
          }

          if (processedCount % 5 === 0) {
            console.log(`\n=== Progress Update ===`)
            console.log(`Processed: ${processedCount}/${totalCount}`)
            console.log(`Skipped: ${skippedCount}`)
            console.log(`Errors: ${errorCount}`)
            console.log(`Cursor position: ${cursorPosition}`)
          }
        } catch (error) {
          console.error(`Error processing ${food.name}:`, error)
          progress.errors.push({
            name: food.name,
            error: (error as Error).message,
          })
          // 错误处理时也更新进度信息
          progress.cursorPosition = cursorPosition
          progress.totalProcessed = totalCount
          saveProgress(progress)
          errorCount++
        }
      }
    }

    console.log('\n=== Summary ===')
    console.log(`Total items: ${totalCount}`)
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

async function checkUnprocessedImages(): Promise<void> {
  try {
    console.log('Checking database for unprocessed base64 images...')
    const client = await pool.connect()
    try {
      // 查询image字段长度超过100的记录（文件名通常不会这么长）
      const result = await client.query(
        'SELECT name, LENGTH(image) as image_length FROM food WHERE LENGTH(image) > 100 ORDER BY name'
      )

      console.log(`\nFound ${result.rows.length} records with base64 images:`)
      result.rows.forEach((row, index) => {
        console.log(`${index + 1}. ${row.name} (${row.image_length} bytes)`)
      })

      if (result.rows.length === 0) {
        console.log('\nAll images have been converted to files!')
      }
    } finally {
      client.release()
    }
  } catch (error) {
    console.error('Error checking unprocessed images:', error)
    throw error
  } finally {
    await pool.end()
  }
}

if (require.main === module) {
  // 运行转换函数
  main().catch((error) => {
    console.error('Fatal error:', error)
    process.exit(1)
  })
}
