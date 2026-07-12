const express = require('express');
const cors = require('cors');
const Groq = require('groq-sdk');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// Initialize Groq with your API key
const groq = new Groq({
    apiKey: process.env.GROQ_API_KEY,
});

if (!process.env.GROQ_API_KEY) {
    console.error('❌ GROQ_API_KEY not found in .env file');
    console.log('Please create a .env file with: GROQ_API_KEY=your_key_here');
    process.exit(1);
}

console.log('📡 Using Groq API Key:', process.env.GROQ_API_KEY.substring(0, 15) + '...');

// Available Groq models (choose one)
const MODELS = [
    'mixtral-8x7b-32768',      // Most capable, good for ESG tasks
    'llama3-70b-8192',         // Very capable
    'llama3-8b-8192',          // Fast and efficient
    'gemma2-9b-it',            // Google's model via Groq
];

// Track which model is working
let workingModel = null;

async function getWorkingModel() {
    if (workingModel) return workingModel;
    
    for (const model of MODELS) {
        try {
            console.log(`🔄 Testing model: ${model}`);
            const chatCompletion = await groq.chat.completions.create({
                messages: [
                    { role: 'user', content: 'Say "OK" in exactly 2 words.' }
                ],
                model: model,
                temperature: 0.7,
                max_tokens: 10,
            });
            
            if (chatCompletion.choices && chatCompletion.choices[0]) {
                workingModel = model;
                console.log(`✅ Using Groq model: ${model}`);
                return model;
            }
        } catch (error) {
            console.log(`❌ ${model} failed:`, error.message);
        }
    }
    
    throw new Error('No working Groq model found');
}

app.post('/api/gemini', async (req, res) => {
    try {
        const { prompt } = req.body;
        
        if (!prompt) {
            return res.status(400).json({ error: 'Prompt is required' });
        }

        console.log('📩 Received prompt:', prompt.substring(0, 60) + '...');

        // Get a working model
        const model = await getWorkingModel();

        // Make the API call to Groq
        const chatCompletion = await groq.chat.completions.create({
            messages: [
                { 
                    role: 'system', 
                    content: 'You are a helpful ESG analyst assistant. Provide concise, professional responses based on the data provided.' 
                },
                { role: 'user', content: prompt }
            ],
            model: model,
            temperature: 0.7,
            max_tokens: 400,
            top_p: 0.9,
        });

        const text = chatCompletion.choices[0]?.message?.content || 'No response generated';
        console.log('✅ Response generated successfully');

        res.json({ 
            content: text, 
            model: model,
            usage: chatCompletion.usage 
        });

    } catch (error) {
        console.error('❌ Error:', error.message);
        
        let errorMessage = 'Failed to generate response';
        let statusCode = 500;
        
        if (error.message.includes('API key')) {
            errorMessage = 'Invalid API key. Please check your GROQ_API_KEY in .env file';
            statusCode = 401;
        } else if (error.message.includes('quota')) {
            errorMessage = 'API quota exceeded. Please check your Groq usage limits';
            statusCode = 429;
        }
        
        res.status(statusCode).json({ 
            error: errorMessage,
            details: error.message 
        });
    }
});

// Health check endpoint
app.get('/api/health', async (req, res) => {
    try {
        const model = await getWorkingModel();
        res.json({ 
            status: 'healthy', 
            provider: 'Groq',
            model: model,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        res.status(500).json({ 
            status: 'unhealthy', 
            error: error.message 
        });
    }
});

// List available models endpoint
app.get('/api/models', async (req, res) => {
    try {
        const models = await groq.models.list();
        res.json({ models: models.data });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`✅ Proxy server running on http://localhost:${PORT}`);
    console.log(`📡 Testing Groq connection...`);
    
    // Test the connection on startup
    getWorkingModel().then(model => {
        console.log(`✅ Connected to Groq using model: ${model}`);
    }).catch(error => {
        console.error(`❌ Failed to connect to Groq:`, error.message);
        console.log(`⚠️ Please check your GROQ_API_KEY in the .env file`);
    });
});