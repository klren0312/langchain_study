import {
  AIMessage,
  BaseMessage,
  HumanMessage,
  MessageStructure,
  MessageType,
  SystemMessage,
  ToolMessage,
} from '@langchain/core/messages'

export const formatMsg = (
  message: BaseMessage<MessageStructure, MessageType>
) => {
  switch (message.type) {
    case 'human':
      const humanMsg = message as HumanMessage
      console.log(`用户消息: ${humanMsg.content}`)
      break
    case 'ai':
      console.log(`助手消息: ${message.content}`)
      const aiMsg = message as AIMessage
      if (
        'tool_calls' in aiMsg &&
        aiMsg.tool_calls &&
        aiMsg.tool_calls.length > 0
      ) {
        console.log(`工具调用: ${JSON.stringify(aiMsg.tool_calls, null, 2)}`)
      }
      break
    case 'tool':
      const toolMsg = message as ToolMessage
      console.log(`工具消息: ${toolMsg.content}`)
      break
    case 'system':
      const systemMsg = message as SystemMessage
      console.log(`系统消息: ${systemMsg.content}`)
      break
    default:
      console.log(`未知消息类型: ${message.type}`)
      break
  }
  if ('name' in message && message.name) {
    console.log(`来源: ${message.name}`)
  }
}
