import { tool } from 'langchain'

export const getUserLocation = tool(
  (_, config) => {
    const { user_id } = config.context
    return user_id === '1' ? '合肥' : '南京'
  },
  {
    name: 'get_user_location',
    description: 'Retrieve user information based on user ID',
  }
)
