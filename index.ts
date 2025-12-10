import { ChatOpenAI } from "@langchain/openai";
import { AIMessage, HumanMessage, SystemMessage, ToolMessage } from "@langchain/core/messages";
import dotenv from "dotenv";
import { tool, createAgent } from "langchain";
import * as z from "zod";

// 加载环境变量
dotenv.config();

// 从环境变量读取 API 配置（推荐生产环境使用）
const apiKey = process.env.API_KEY;
const model = process.env.MODEL_NAME || "doubao-seed-1-6-lite-251015";
const baseURL =
  process.env.API_BASE_URL || "https://ark.cn-beijing.volces.com/api/v3";
const temperature = parseFloat(process.env.TEMPERATURE || "0.7");
const streaming = process.env.STREAMING === "true";

const getWeather = tool(
  (input) => `It's always rainy in ${input.city}!`,
  {
    name: "get_weather",
    description: "Get the weather for a given city",
    schema: z.object({
      city: z.string().describe("The city to get the weather for"),
    }),
  }
);

// 使用豆包 API 的配置示例
const chatOpenAi = new ChatOpenAI({
  model: model,
  apiKey: apiKey || "54ddf437-b287-40d7-8fe6-cb5ba92ae7ed",
  configuration: {
    baseURL: baseURL,
  },
  temperature: temperature,
  streaming: streaming,
});

const agent = createAgent({
  model: chatOpenAi,
  tools: [getWeather],
})


// 使用示例
async function run() {
  try {
 

    console.log("正在调用豆包 API...");

    // 第一次调用：获取模型响应（可能包含工具调用）
    const result = await agent.invoke({
      messages: [{ role: "user", content: "合肥的天气怎么样" }],
    });

    console.log("\n豆包 API 响应成功:");

    result.messages.forEach((message, index) => {
      console.log(`\n消息 ${index + 1} (${message.type}):`);
      switch(message.type) {
        case 'human':
          const humanMsg = message as HumanMessage;
          console.log(`用户消息: ${humanMsg.content}`);
          break;
        case 'ai':
          console.log(`助手消息: ${message.content}`);
          const aiMsg = message as AIMessage;
          if ('tool_calls' in aiMsg && aiMsg.tool_calls && aiMsg.tool_calls.length > 0) {
            console.log(`工具调用: ${JSON.stringify(aiMsg.tool_calls, null, 2)}`);
          }
          break;
        case 'tool':
          const toolMsg = message as ToolMessage;
          console.log(`工具消息: ${toolMsg.content}`);
          break;
        case 'system':
          const systemMsg = message as SystemMessage;
          console.log(`系统消息: ${systemMsg.content}`);
          break;
        default:
          console.log(`未知消息类型: ${message.type}`);
          break;
      }
      if ('name' in message && message.name) {
        console.log(`来源: ${message.name}`);
      }
    });

  } catch (error: unknown) {
    console.error("\n调用豆包 API 时出错:");
    // 检查 error 是否为对象类型
    const errorObj = error as Record<string, unknown>;
    if (errorObj.status === 401) {
      console.error("错误类型: 认证失败");
      console.error("解决方案: 请检查并替换为正确的豆包 API 密钥");
    } else if (errorObj.status === 404) {
      console.error("错误类型: 模型不存在");
      console.error("解决方案: 请检查并替换为正确的豆包模型名称");
    } else {
      console.error("错误信息:", errorObj.message || String(error));
      if (errorObj.lc_error_code) {
        console.error("LangChain 错误代码:", errorObj.lc_error_code);
      }
    }
  }
}

run();
