import { tool } from 'langchain'
import { z } from 'zod'

export const getWeather = tool(
  (input) => `It's always rainy in ${input.city}!`,
  {
    name: 'get_weather_for_location',
    description: 'Get the weather for a given city',
    schema: z.object({
      city: z.string().describe('The city to get the weather for'),
    }),
  }
)
