import { Pool, PoolConfig } from 'pg'
import axios from 'axios'
import dotenv from 'dotenv'
dotenv.config()

interface FoodItem {
  name: string
  image?: string
}
console.log(process.env.DB_HOST)
const poolConfig: PoolConfig = {
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT as string),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
}

const pool = new Pool(poolConfig)

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function getFoodItems(): Promise<FoodItem[]> {
  try {
    const client = await pool.connect()
    try {
      const result = await client.query<FoodItem>(
        'SELECT name, image FROM food'
      )
      return result.rows
    } finally {
      client.release()
    }
  } catch (error) {
    console.error('Error fetching food items:', error)
    throw error
  }
}

async function testConnection(): Promise<void> {
  try {
    const client = await pool.connect()
    try {
      await client.query('SELECT NOW()')
      console.log('Database connection successful')
    } finally {
      client.release()
    }
  } catch (error) {
    console.error('Database connection failed:', error)
    throw error
  }
}

async function main(): Promise<void> {
  try {
    console.log('Testing database connection...')
    await testConnection()

    console.log('\nFetching all food items...')
    const foodItems = await getFoodItems()
    console.log(`Found ${foodItems.length} food items`)

    let processedCount = 0
    let skippedCount = 0
    let errorCount = 0

    for (const food of foodItems) {
      try {
        if (food.image) {
          console.log(`Skipping ${food.name} (image already exists)`)
          skippedCount++
          continue
        }

        console.log(`\nProcessing: ${food.name}`)
        console.log('Generating image...')
        const imageUrl = await generateImage(food.name)

        if (!imageUrl) {
          console.error(`Failed to generate image for: ${food.name}`)
          errorCount++
          continue
        }

        console.log('Downloading image and converting to base64...')
        const base64Image = await downloadImageAsBase64(imageUrl)

        console.log('Updating database...')
        await updateFoodImage(food.name, base64Image)
        processedCount++

        console.log('Waiting 30 seconds before next request (IPM limit: 2)...')
        await sleep(30000)
      } catch (error) {
        console.error(`Error processing ${food.name}:`, error)
        errorCount++
      }
    }

    console.log('\n=== Summary ===')
    console.log(`Total items: ${foodItems.length}`)
    console.log(`Processed: ${processedCount}`)
    console.log(`Skipped: ${skippedCount}`)
    console.log(`Errors: ${errorCount}`)
  } catch (error) {
    console.error('Error:', error)
  } finally {
    await pool.end()
  }
}

if (require.main === module) {
  main()
}

async function generateImage(name: string) {
  let data = JSON.stringify({
    model: 'Kwai-Kolors/Kolors',
    prompt: `高质量正式食材展示图片，${name}，严格符合该食材的生物学特征与外观质感，形态、颜色、纹理准确无误，采用居中或三分法经典构图，主体占据画面60-70%空间，背景简洁不抢镜，使用45°角柔光主光源搭配补光布光方案，呈现自然立体感，避免过曝或阴影死黑，细节达到8K分辨率级别清晰呈现，食材的肌理纹路、光泽质感清晰可见，可搭配素色陶瓷/玻璃容器或浅色木质台面作为基础场景，无花哨装饰元素。`,
    negative_prompt:
      '低质量，模糊，扭曲，错误主体，品种混淆，构图失衡，过曝，死黑阴影，花哨装饰，卡通风格，手绘风格，文字水印，杂乱背景，塑料质感，灰尘污渍，反光过强，色彩失真',
    image_size: '1024x1024',
    batch_size: 1,
    num_inference_steps: 25,
    guidance_scale: 7.5,
  })

  let config = {
    method: 'post',
    maxBodyLength: Infinity,
    url: 'https://api.siliconflow.cn/v1/images/generations',
    headers: {
      Authorization: `Bearer ${process.env.SILICONFLOW_API_KEY}`,
      'Content-Type': 'application/json',
    },
    data: data,
  }

  const res = await axios.request(config)
  if (res.data.images && res.data.images.length > 0) {
    return res.data.images[0].url
  }
}

async function downloadImageAsBase64(imageUrl: string): Promise<string> {
  try {
    const response = await axios.get(imageUrl, { responseType: 'arraybuffer' })
    const base64 = Buffer.from(response.data, 'binary').toString('base64')
    return base64
  } catch (error) {
    console.error('Error downloading image:', error)
    throw error
  }
}

async function updateFoodImage(
  name: string,
  base64Image: string
): Promise<void> {
  try {
    const client = await pool.connect()
    try {
      await client.query('UPDATE food SET image = $1 WHERE name = $2', [
        base64Image,
        name,
      ])
      console.log(`Updated image for: ${name}`)
    } finally {
      client.release()
    }
  } catch (error) {
    console.error('Error updating food image:', error)
    throw error
  }
}
