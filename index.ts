import { ChatOpenAI } from "@langchain/openai";
import { HumanMessage, ToolMessage } from "@langchain/core/messages";
import dotenv from "dotenv";
import { tool } from "langchain";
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

const chatOpenAiWithTools = chatOpenAi.bindTools([getWeather]);

// 使用示例
async function run() {
  try {
    const messages: (HumanMessage | ToolMessage)[] = [
      new HumanMessage(
        "合肥的天气怎么样"
      ),
    ];

    console.log("正在调用豆包 API...");

    // 第一次调用：获取模型响应（可能包含工具调用）
    const result = await chatOpenAiWithTools.invoke(messages);

    console.log("\n豆包 API 响应成功:");
    console.log("内容:", result.content);
    console.log("\n响应元数据:", result.response_metadata);
    console.log("\n工具调用:", result.tool_calls);
    
    // 检查是否有工具调用
    if (result.tool_calls && result.tool_calls.length > 0) {
      console.log("\n执行工具调用...");
      
      // 执行工具调用
      const toolResults = [];
      for (const toolCall of result.tool_calls) {
        if (toolCall.name === "get_weather") {
          const toolResult = await getWeather.invoke(toolCall.args as { city: string });
          console.log(`\n工具 ${toolCall.name} 执行结果:`, toolResult);
          toolResults.push({
            name: toolCall.name,
            toolCallId: toolCall.id,
            output: toolResult
          });
        }
      }
      
      // 将工具调用结果添加到消息历史中
      messages.push(result as any);

      for (const toolResult of toolResults) {
        messages.push(
          new ToolMessage({
            content: toolResult.output,
            tool_call_id: toolResult.toolCallId ?? "",
            name: toolResult.name
          })
 
        );
      }
      
      // 第二次调用：将工具结果返回给模型，获取最终响应
      console.log("\n将工具结果返回给模型，获取最终响应...");
      const finalResult = await chatOpenAiWithTools.invoke(messages);
      
      console.log("\n最终响应:");
      console.log("内容:", finalResult.content);
      console.log("\n响应元数据:", finalResult.response_metadata);
      console.log("\n最终响应工具调用:", finalResult.tool_calls);
    }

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
