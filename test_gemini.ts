import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

async function testGemini() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("GEMINI_API_KEY not found in process.env");
    return;
  }
  
  console.log("API Key found (length):", apiKey.length);
  
  const ai = new GoogleGenAI({ apiKey });
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: "Hello, this is a test.",
    });
    console.log("Response successful:", response.text);
  } catch (error: any) {
    console.error("Response failed:", error.message);
  }
}

testGemini();
