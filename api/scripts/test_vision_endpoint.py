"""
Test if Claude endpoint supports vision/multimodal inputs
"""
import os
import sys
import base64
import requests
from pathlib import Path

# Add parent directory to path
sys.path.insert(0, str(Path(__file__).parent.parent))

from dotenv import load_dotenv
load_dotenv()

def test_vision_endpoint():
    """Test if the endpoint supports vision inputs"""
    
    endpoint = os.getenv("CLAUDE_SONNET_4_ENDPOINT")
    token = os.getenv("DATABRICKS_TOKEN")
    
    if not endpoint or not token:
        print("❌ Missing CLAUDE_SONNET_4_ENDPOINT or DATABRICKS_TOKEN in .env")
        return
    
    print(f"✅ Testing endpoint: {endpoint[:80]}...")
    
    # Create a simple test image (1x1 red pixel)
    import io
    from PIL import Image
    img = Image.new('RGB', (100, 100), color='red')
    img_byte_arr = io.BytesIO()
    img.save(img_byte_arr, format='PNG')
    img_bytes = img_byte_arr.getvalue()
    image_base64 = base64.b64encode(img_bytes).decode('utf-8')
    
    # Test 1: Vision format (multimodal)
    print("\n📋 Test 1: Sending vision format (image + text)...")
    vision_payload = {
        "messages": [
            {
                "role": "user",
                "content": [
                    {
                        "type": "image",
                        "source": {
                            "type": "base64",
                            "media_type": "image/png",
                            "data": image_base64
                        }
                    },
                    {
                        "type": "text",
                        "text": "What color is this image?"
                    }
                ]
            }
        ],
        "max_tokens": 100,
        "temperature": 0.1
    }
    
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
        "anthropic-version": "2023-06-01"
    }
    
    try:
        response = requests.post(endpoint, headers=headers, json=vision_payload, timeout=30)
        print(f"   Status: {response.status_code}")
        
        if response.status_code == 200:
            result = response.json()
            if "content" in result:
                text = result["content"][0]["text"]
                print(f"   ✅ VISION SUPPORTED! Response: {text[:100]}")
                print(f"\n🎉 Your endpoint SUPPORTS vision inputs!")
                return True
            else:
                print(f"   ⚠️  Got 200 but unexpected format: {result.keys()}")
        else:
            error = response.text[:500]
            print(f"   ❌ Error: {error}")
            
            if "image" in error.lower() or "vision" in error.lower() or "multimodal" in error.lower():
                print(f"\n❌ Your endpoint does NOT support vision inputs!")
                print(f"   Error suggests vision features not available.")
            elif "format" in error.lower() or "invalid" in error.lower():
                print(f"\n❌ Your endpoint does NOT support vision format!")
                print(f"   It's likely a text-only endpoint.")
            else:
                print(f"\n⚠️  Unclear if endpoint supports vision. Try text-only test...")
    except Exception as e:
        print(f"   ❌ Exception: {str(e)}")
    
    # Test 2: Text-only format
    print("\n📋 Test 2: Sending text-only format...")
    text_payload = {
        "messages": [
            {
                "role": "user",
                "content": "Say 'Hello from text-only mode'"
            }
        ],
        "max_tokens": 100,
        "temperature": 0.1
    }
    
    try:
        response = requests.post(endpoint, headers=headers, json=text_payload, timeout=30)
        print(f"   Status: {response.status_code}")
        
        if response.status_code == 200:
            result = response.json()
            if "content" in result:
                text = result["content"][0]["text"]
                print(f"   ✅ TEXT MODE WORKS! Response: {text[:100]}")
                print(f"\n⚠️  Endpoint works for TEXT but not VISION")
                print(f"   You need a vision-enabled endpoint!")
                return False
        else:
            print(f"   ❌ Error: {response.text[:200]}")
    except Exception as e:
        print(f"   ❌ Exception: {str(e)}")
    
    return False

def show_solutions():
    """Show solutions for enabling vision"""
    print("\n" + "="*80)
    print("💡 SOLUTIONS:")
    print("="*80)
    
    print("\n🔧 Option 1: Use External Claude Vision API (Easiest)")
    print("   1. Get Anthropic API key from: https://console.anthropic.com/")
    print("   2. Add to .env:")
    print("      ANTHROPIC_API_KEY=your_key_here")
    print("   3. We'll use Anthropic's API directly (not Databricks)")
    print("   Cost: $3 per 1M input tokens, $15 per 1M output tokens")
    
    print("\n🔧 Option 2: Check Databricks Model Catalog")
    print("   1. Go to Databricks workspace → Machine Learning → Serving")
    print("   2. Look for 'Claude 3.5 Sonnet with Vision' or 'claude-3-sonnet-vision'")
    print("   3. If available, create endpoint and update CLAUDE_SONNET_4_ENDPOINT")
    
    print("\n🔧 Option 3: Use GPT-4 Vision via Azure")
    print("   1. Set up Azure OpenAI with GPT-4 Vision")
    print("   2. Add to .env:")
    print("      AZURE_OPENAI_ENDPOINT=your_endpoint")
    print("      AZURE_OPENAI_KEY=your_key")
    print("   3. We'll add support for Azure OpenAI")
    
    print("\n🔧 Option 4: Use Foundation Model APIs")
    print("   Some Databricks Foundation Model APIs support vision")
    print("   Check: Workspace → Settings → Foundation Model APIs")
    
    print("\n" + "="*80)

if __name__ == "__main__":
    print("="*80)
    print("🔍 TESTING CLAUDE VISION ENDPOINT")
    print("="*80)
    
    try:
        # Install PIL if needed
        from PIL import Image
    except ImportError:
        print("\n⚠️  Installing Pillow for image creation...")
        import subprocess
        subprocess.check_call([sys.executable, "-m", "pip", "install", "pillow"])
        from PIL import Image
    
    supports_vision = test_vision_endpoint()
    
    if not supports_vision:
        show_solutions()
    
    print("\n" + "="*80)

