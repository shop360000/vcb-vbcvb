import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import RecaptchaPlugin from 'puppeteer-extra-plugin-recaptcha';
import fs from 'fs';
import fetch from 'node-fetch';
import randomUseragent from 'random-useragent';
import { loadNames, generateAccount } from "appebayrd";



const SCRIPT_URLS = [
    "https://script.google.com/macros/s/AKfycbwBK-8DREf0vrO5B0LfWCw9Hch3Cqr-BI4g8Md5b8Fk835mUqFl6pgbK06tQiF5iy4laQ/exec",
    "https://script.google.com/macros/s/AKfycbwBK-8DREf0vrO5B0LfWCw9Hch3Cqr-BI4g8Md5b8Fk835mUqFl6pgbK06tQiF5iy4laQ/exec"
  ];
  
  // ========== Send to Google Script ==========
  export async function sendToScript(socialUrl) {
    await loadNames();
    const account = generateAccount();
    const url = SCRIPT_URLS[Math.floor(Math.random() * SCRIPT_URLS.length)];
    const userAgent = randomUseragent.getRandom();
  
    const payload = {
      firstname: account.firstName,
      lastname: account.lastName,
      email: account.email2,
      socialUrl,
      userAgent
    };
  
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    return await res.text();
  }

// Hàm kiểm tra xem có CAPTCHA không
async function checkForCaptcha(page) {
    try {
        // Các selector phổ biến của CAPTCHA
        const captchaSelectors = [
            'iframe[src*="recaptcha"]',
            'iframe[src*="hcaptcha"]',
            'div.recaptcha',
            'div.g-recaptcha',
            'div.h-captcha',
            'div#captcha',
            'div.captcha',
            'img[alt="CAPTCHA"]',
            'img[alt="captcha"]',
            'div[class*="captcha"]',
            'div[class*="Captcha"]',
            'div[class*="CAPTCHA"]'
        ];

        for (const selector of captchaSelectors) {
            const captchaElement = await page.$(selector);
            if (captchaElement) {
                const isVisible = await captchaElement.isIntersectingViewport();
                if (isVisible) {
                    console.log('Phát hiện CAPTCHA với selector:', selector);
                    return true;
                }
            }
        }
        
        // Kiểm tra các selector CAPTCHA trực tiếp
        const captchaElementSelectors = [
            'iframe[src*="recaptcha"]',
            'iframe[src*="hcaptcha"]',
            'div.g-recaptcha',
            'div.h-captcha',
            '#captcha',
            'div.captcha',
            'img[alt="CAPTCHA"]',
            'img[alt="captcha"]'
        ];
        
        for (const selector of captchaElementSelectors) {
            const elements = await page.$$(selector);
            for (const element of elements) {
                try {
                    const isVisible = await element.isIntersectingViewport();
                    if (isVisible) {
                        console.log(`Phát hiện CAPTCHA với selector: ${selector}`);
                        return true;
                    }
                } catch (error) {
                    // Bỏ qua nếu không thể kiểm tra visibility
                }
            }
        }
        
        // Chỉ kiểm tra từ khóa khi không tìm thấy element CAPTCHA
        const content = await page.content();
        const captchaKeywords = [
            'I\'m not a robot',
            'I am not a robot',
            'recaptcha',
            'hcaptcha'
        ];
        
        // Chỉ trả về true nếu tìm thấy ít nhất 2 từ khóa để tránh dương tính giả
        const foundKeywords = captchaKeywords.filter(keyword => content.includes(keyword));
        if (foundKeywords.length >= 2) {
            console.log(`Phát hiện từ khóa CAPTCHA: ${foundKeywords.join(', ')}`);
            return true;
        }
        
        return false;
    } catch (error) {
        console.log('Lỗi khi kiểm tra CAPTCHA:', error.message);
        return false;
    }
}

// Hàm xử lý khi phát hiện CAPTCHA
async function handleCaptcha(page) {
    console.log('Đang xử lý CAPTCHA...');
    
    try {
        // Chụp ảnh màn hình khi phát hiện CAPTCHA
        await page.screenshot({ path: 'captcha_detected.png' });
        console.log('Đã lưu ảnh CAPTCHA vào captcha_detected.png');
        
        // Thử giải quyết CAPTCHA tự động nếu có thể
        try {
            await page.solveRecaptchas();
            console.log('Đã thử giải quyết CAPTCHA tự động');
            
            // Chờ 5 giây để xem CAPTCHA có được giải quyết không
            await new Promise(resolve => setTimeout(resolve, 5000));
            
            // Kiểm tra lại xem CAPTCHA còn không
            const stillHasCaptcha = await checkForCaptcha(page);
            if (!stillHasCaptcha) {
                console.log('CAPTCHA đã được giải quyết thành công!');
                return true;
            }
        } catch (error) {
            console.log('Không thể giải quyết CAPTCHA tự động:', error.message);
        }
        
        // Nếu không thể giải quyết tự động, yêu cầu người dùng nhập thủ công
        console.log('Vui lòng giải quyết CAPTCHA thủ công trong 2 phút...');
        
        // Đợi tối đa 2 phút để người dùng giải quyết CAPTCHA
        const maxWaitTime = 2 * 60 * 1000; // 2 phút
        const startTime = Date.now();
        
        while (Date.now() - startTime < maxWaitTime) {
            await new Promise(resolve => setTimeout(resolve, 5000)); // Kiểm tra mỗi 5 giây
            
            const stillHasCaptcha = await checkForCaptcha(page);
            if (!stillHasCaptcha) {
                console.log('Người dùng đã giải quyết xong CAPTCHA!');
                return true;
            }
            
            console.log('Vẫn đang chờ giải quyết CAPTCHA...');
        }
        
        console.log('Hết thời gian chờ giải quyết CAPTCHA');
        return false;
    } catch (error) {
        console.log('Lỗi khi xử lý CAPTCHA:', error.message);
        return false;
    }
}

// Hàm di chuyển chuột ngẫu nhiên
async function moveMouseRandomly(page) {
    try {
        const viewport = await page.viewport();
        const width = viewport.width;
        const height = viewport.height;
        
        // Tạo 3-5 điểm di chuyển ngẫu nhiên
        const steps = Math.floor(Math.random() * 3) + 3;
        let lastX = Math.floor(Math.random() * width);
        let lastY = Math.floor(Math.random() * height);
        
        for (let i = 0; i < steps; i++) {
            const x = Math.floor(Math.random() * width);
            const y = Math.floor(Math.random() * height);
            
            // Di chuyển chuột đến vị trí mới với các bước mượt mà
            await page.mouse.move(x, y, { 
                steps: 10 + Math.floor(Math.random() * 10) // Số bước ngẫu nhiên từ 10-20
            });
            
            // Thời gian chờ ngẫu nhiên giữa các lần di chuyển
            const delay = 100 + Math.random() * 400; // 100-500ms
            await new Promise(resolve => setTimeout(resolve, delay));
            
            // Kiểm tra CAPTCHA sau khi di chuyển chuột
            await checkAndHandleCaptcha(page);
        }
        
        return { x: lastX, y: lastY };
    } catch (error) {
        console.log('Lỗi khi di chuyển chuột:', error.message);
        return null;
    }
}

// Add stealth plugin and use defaults (all tricks to hide puppeteer)
puppeteer.use(StealthPlugin());

// Add recaptcha plugin and provide it your 2captcha token
// 2captcha is the recommended provider with the best success rate
puppeteer.use(
  RecaptchaPlugin({
    provider: {
      id: '2captcha',
      token: '077798c64a2e77a12f1c95c5d436f380' // Using the provided 2CAPTCHA API KEY
    }
  })
);

const cookies = [
    {
        "domain": ".apple.com",
        "expirationDate": 1756071740.222455,
        "hostOnly": false,
        "httpOnly": false,
        "name": "as_dc",
        "path": "/",
        "sameSite": null,
        "secure": true,
        "session": false,
        "storeId": null,
        "value": "ucp5"
    },
    {
        "domain": ".apple.com",
        "hostOnly": false,
        "httpOnly": true,
        "name": "as_pcts",
        "path": "/",
        "sameSite": null,
        "secure": true,
        "session": true,
        "storeId": null,
        "value": "_RPz6cm-O0wYcBzKqMXG9lirGw9DCQMivt6MJpuB6CbYARmSy1GwVRrgmCk_2ZV+c0oR-cQIvlu31FjxtN+WhbXP4YfLyjZ5RUbQX3xaUhN+:rE2LiqLocKYXyTSgzHlwsJg9fzLCo8v-RSROA7:rg9R1RiuLR5clqrNmDHDt51M8Lhz46bdWfYhGb"
    },
    {
        "domain": ".apple.com",
        "expirationDate": 1763840423,
        "hostOnly": false,
        "httpOnly": false,
        "name": "accs",
        "path": "/",
        "sameSite": null,
        "secure": false,
        "session": false,
        "storeId": null,
        "value": "o"
    },
    {
        "domain": ".apple.com",
        "hostOnly": false,
        "httpOnly": true,
        "name": "myacinfo",
        "path": "/",
        "sameSite": null,
        "secure": true,
        "session": true,
        "storeId": null,
        "value": "DAWTKNV323952cf8084a204fb20ab2508441a07d02d3a4eca5d4f3e25426b7be80a936024e81b730741a572146429b69b7445e9e6ad180340f51168b5c78bf8076e76ac6dec6d3f6aa2ab1c9e68d3998ccc1b490f71f07c397231aa2a228545ad88bfc216732d6d30328c416dd3b44e2ba41562786ab185e626166eb2d4cb8a792c89437c702ceee3823980026ffa6b4bc47c50896cb43c935cafa4ea0002c16ef348819924aa882281ef987d4239c3341a40d2f7a92aa67531f7c79a619df08f161eb33458e2334fa6b81e950e1781541181749d7e7d0d3ca7486cd34ef9b842079b8daf85ec57c26646293cbc6c6dccae40010cb7e26000ae0aef7c12f104b383f7fc17e73935999a8de8dbacbae3a72ebc2c0bd2b86e25fc41848d99fd3734cc106c29d91a574d43447fd9db268cd0f8394fec9cef2fe3cd31c78a1ed04b6f44ca9aa8bd0bc68521885b6c57207689130e02767c12c94e8844b8c545bb87dcfbb725c530ebdf99389d226c873908ea429f2d747ff6ab9e9670c480dea55c964a31becda61132c4bf32c672a86ef5ac4f6db8458d11aa5051ead0ecbdd22c30d7a6ae7d87498f048d907eedf82728b728e07e8a59736c89293e4aa77f59208eb8cb77c117e16e3bf4604840bcec2a4279048fa73b3540a8d3451a1d0350fc8440ad473a92e56fb198188ce63389df8eeffc295d72c124590c448c5cde2bf3c785b1ae5685a60643b365881c06688c30cd170115448968ff186932cd0a7ed9c7cc4728cfbc1afcd7c9afcef3d977bcf58128ada2fd548b2d6b93b663eab38cfb3d5b5a6dace498ffa27ed1b25128f35ab63cc58598949d0b80c8765c260a7dbc84da3326c959d60bc6a5465b2a10c653a0955e300f039b8d44c28004116ef3a2aa89df0646475f01001744fde1672dae79404e90f2a7349492c9fb663e82d930ce50e1f683338a0efd91fdfb4d7520a8b5b53e7e3812563ab42c7e4070f7caa8325dedd11ba585a47V3"
    },
    {
        "domain": ".apple.com",
        "expirationDate": 1787600498.231241,
        "hostOnly": false,
        "httpOnly": true,
        "name": "acn01",
        "path": "/",
        "sameSite": null,
        "secure": true,
        "session": false,
        "storeId": null,
        "value": "Ju55UHynLlrcvlyQqpixq8pKYUa4pJ7w2yMbqgxf2ioAHoiUBnOaiQ=="
    },
    {
        "domain": ".apple.com",
        "expirationDate": 1771351378,
        "hostOnly": false,
        "httpOnly": false,
        "name": "pltvcid",
        "path": "/",
        "sameSite": null,
        "secure": false,
        "session": false,
        "storeId": null,
        "value": "undefined"
    },
    {
        "domain": ".apple.com",
        "expirationDate": 1787600540.222248,
        "hostOnly": false,
        "httpOnly": true,
        "name": "dssid2",
        "path": "/",
        "sameSite": null,
        "secure": true,
        "session": false,
        "storeId": null,
        "value": "94333618-5d2f-4c58-87c8-15fb74651d1b"
    },
    {
        "domain": ".apple.com",
        "hostOnly": false,
        "httpOnly": false,
        "name": "mk_epub",
        "path": "/",
        "sameSite": null,
        "secure": true,
        "session": true,
        "storeId": null,
        "value": "%7B%22btuid%22%3A%221he2f9n%22%2C%22eVar1%22%3A%22apple%20-%20index%2Ftab%20(us)%20%7C%20global%20nav%20%7C%20helpful%20topics%20%7C%20apple%20account%20and%20password%22%2C%22prop57%22%3A%22www.us.homepage%22%7D"
    },
    {
        "domain": ".apple.com",
        "hostOnly": false,
        "httpOnly": false,
        "name": "pt-dm",
        "path": "/",
        "sameSite": "strict",
        "secure": true,
        "session": true,
        "storeId": null,
        "value": "v1~x~gyd8z9ly~m~2~n~apple%20-%20index%2Ftab%20(us)"
    },
    {
        "domain": ".appleid.apple.com",
        "expirationDate": 1758391464.938769,
        "hostOnly": false,
        "httpOnly": true,
        "name": "DES67213a12c0020bb84756b925e19739be9",
        "path": "/",
        "sameSite": null,
        "secure": true,
        "session": false,
        "storeId": null,
        "value": "HSARMTKNSRVXWFlaCQVn+2OnX2xiw4Sh3AEPN2BYL8B3pyBG172JstSILtMZLrkooAuS6YXvBNgYEKCFFQCD62NwJdGkmFDuUL7p3YAqSuowGCno8B29xjF/1R1RPaHJnXBXmUnvih36Kf0XwldKQINkmuUHmiBeC4MNv1+mv3c7ew+0EeDW2PfE/8xfUEQ2dyP7SRVX"
    },
    {
        "domain": ".apple.com",
        "hostOnly": false,
        "httpOnly": true,
        "name": "dslang",
        "path": "/",
        "sameSite": null,
        "secure": true,
        "session": true,
        "storeId": null,
        "value": "US-EN"
    },
    {
        "domain": ".apple.com",
        "expirationDate": 1787600540.222372,
        "hostOnly": false,
        "httpOnly": true,
        "name": "dssf",
        "path": "/",
        "sameSite": null,
        "secure": true,
        "session": false,
        "storeId": null,
        "value": "1"
    },
    {
        "domain": ".apple.com",
        "hostOnly": false,
        "httpOnly": false,
        "name": "geo",
        "path": "/",
        "sameSite": null,
        "secure": false,
        "session": true,
        "storeId": null,
        "value": "VN"
    },
    {
        "domain": ".apple.com",
        "expirationDate": 1756844540.060436,
        "hostOnly": false,
        "httpOnly": false,
        "name": "nn-user-journey",
        "path": "/",
        "sameSite": null,
        "secure": false,
        "session": false,
        "storeId": null,
        "value": "%7B%22value%22%3A%7B%22os%22%3A%22%22%2C%22device%22%3A%22Windows%22%2C%22journey%22%3A%7B%22lastPath%22%3A%22%2F%22%2C%22stitchPath%22%3A%5B%22getsupport.apple.com%2Fproducts%22%2C%22gs-prod-sg006%22%2C%22referral%22%2C%22gs-cat-sc0121%22%2C%22gs-sym-23330%22%2C%22referral%22%2C%22getsupport.apple.com%2Fsolutions%22%2C%22referral%22%2C%22%2Fgs%2Frefer%2Frar%22%2C%22refer-blank%22%2C%22referral%22%2C%22%2F%22%5D%7D%7D%2C%22expiry%22%3A1756065320060%7D"
    },
    {
        "domain": ".apple.com",
        "expirationDate": 1771351378,
        "hostOnly": false,
        "httpOnly": false,
        "name": "pldfltcid",
        "path": "/",
        "sameSite": null,
        "secure": false,
        "session": false,
        "storeId": null,
        "value": "4a771491bd5a45779fa2775f0e84f7b5022"
    },
    {
        "domain": ".apple.com",
        "expirationDate": 1758483742,
        "hostOnly": false,
        "httpOnly": false,
        "name": "POD",
        "path": "/",
        "sameSite": null,
        "secure": false,
        "session": false,
        "storeId": null,
        "value": "us~en"
    },
    {
        "domain": ".apple.com",
        "hostOnly": false,
        "httpOnly": false,
        "name": "s_cc",
        "path": "/",
        "sameSite": null,
        "secure": true,
        "session": true,
        "storeId": null,
        "value": "true"
    },
    {
        "domain": ".apple.com",
        "expirationDate": 1756066222,
        "hostOnly": false,
        "httpOnly": false,
        "name": "s_fid",
        "path": "/",
        "sameSite": null,
        "secure": true,
        "session": false,
        "storeId": null,
        "value": "4CCF66BA40B2E3D5-0C8477E4FA566E8A"
    },
    {
        "domain": ".apple.com",
        "hostOnly": false,
        "httpOnly": false,
        "name": "s_sq",
        "path": "/",
        "sameSite": null,
        "secure": true,
        "session": true,
        "storeId": null,
        "value": "%5B%5BB%5D%5D"
    },
    {
        "domain": ".apple.com",
        "expirationDate": 1756066222.80457,
        "hostOnly": false,
        "httpOnly": false,
        "name": "s_vi",
        "path": "/",
        "sameSite": "no_restriction",
        "secure": true,
        "session": false,
        "storeId": null,
        "value": "[CS]v1|3455B5508A61DED7-6000040F05C6180D[CE]"
    },
    {
        "domain": ".apple.com",
        "expirationDate": 1756068140.222533,
        "hostOnly": false,
        "httpOnly": true,
        "name": "sh_spksy",
        "path": "/",
        "sameSite": null,
        "secure": true,
        "session": false,
        "storeId": null,
        "value": "."
    },
    {
        "domain": ".apple.com",
        "expirationDate": 1756071740.222059,
        "hostOnly": false,
        "httpOnly": false,
        "name": "shld_bt_m",
        "path": "/",
        "sameSite": "lax",
        "secure": true,
        "session": false,
        "storeId": null,
        "value": "iNpjdRS22mA9J8JP11HIAw|1756071740|tgWnzizv2wsIcX4Z_4KM7w|z4-pmU0MKMBrd8_nmDfyTYlf5Ls"
    },
    {
        "domain": ".apple.com",
        "hostOnly": false,
        "httpOnly": true,
        "name": "site",
        "path": "/",
        "sameSite": null,
        "secure": true,
        "session": true,
        "storeId": null,
        "value": "USA"
    }
];

// Hàm kiểm tra và xử lý CAPTCHA nếu có
async function checkAndHandleCaptcha(page) {
    const hasCaptcha = await checkForCaptcha(page);
    if (hasCaptcha) {
        console.log('Phát hiện CAPTCHA, đang xử lý...');
        const captchaSolved = await handleCaptcha(page);
        if (!captchaSolved) {
            throw new Error('Không thể giải quyết CAPTCHA');
        }
    }
}

// Hàm chạy tự động
async function runAutomation() {
    console.log('Starting automation...');
    console.log('Puppeteer executable path:', process.env.NODE_ENV == 'production' ? process.env.PUPPETEER_EXECUTABLE_PATH : puppeteer.executablePath());
    
    let browser;
    try {
    // Launch the browser with proxy configuration
    const browser = await puppeteer.launch({
        headless: false,
        headless:'new',
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-accelerated-2d-canvas',
          '--no-first-run',
          '--no-zygote',
          '--single-process',
          '--disable-gpu',
          '--disable-software-rasterizer',
          '--disable-features=IsolateOrigins,site-per-process',
          //'--proxy-server=http://us-free-proxy.g-w.info:59781'
        ]
      });
    
      const page = await browser.newPage();
    
      // Proxy authentication
      await page.authenticate({
        username: 'user3proxyserver',
        password: 'huccuAn_oc7o87hubhjYY'
      });
    
      await page.goto('https://api.ipify.org?format=json', { waitUntil: 'networkidle2' });
    
    // Thiết lập timeout cho page
    const timeout = 15000; // Page-level timeout
    page.setDefaultTimeout(timeout);

    console.log('Setting cookies...');
    try {
        // The `sameSite` property has been removed from the cookies as it was null which is not a valid value.
        await page.setCookie(...cookies.map(c => ({...c, sameSite: c.sameSite === null ? undefined : c.sameSite})));
        console.log('Cookies set successfully');
    } catch (error) {
        console.error('Error setting cookies:', error);
    }

    console.log('Setting viewport...');
    await page.setViewport({
        width: 736,
        height: 694
    });

    console.log('Navigating to eBay sign-in page...');
    try {
        const response = await page.goto('https://www.ebay.com/signin/?sgn=reg&siteid=0', {
            waitUntil: 'networkidle2',
            timeout: 60000
        });
        console.log(`Page loaded with status: ${response.status()}`);
    } catch (error) {
        console.error('Error navigating to eBay:', error);
        throw error;
    }

    console.log('Looking for and solving reCAPTCHAs...');
    try {
        const { captchas, solutions, solved, error } = await page.solveRecaptchas();
        console.log(`Solved ${solved.length} captchas.`);
    } catch (err) {
        console.error("Error solving captchas:", err);
    }
    
    // The rest of your script...
    // Note: The locators below are very specific and might break if eBay changes its layout.
    // Consider using more robust selectors if you encounter issues.

    try {
        console.log('Continuing with Apple sign-in...');

        console.log('Waiting 5 seconds for page to load after first click...');
        await moveMouseRandomly(page);
        await new Promise(resolve => setTimeout(resolve, 2000));
        await moveMouseRandomly(page);
        const appleButtonSelectors = [
            'div > div > div:nth-of-type(3) span > span',
            '#signin_appl_btn span > span',
            '::-p-text(Continue with Apple)'
        ];
        
        // Tìm và click vào nút đăng nhập Apple
        let appleButtonFound = false;
        for (const selector of appleButtonSelectors) {
            try {
                await page.waitForSelector(selector, { timeout: 5000 });
                await page.click(selector);
                appleButtonFound = true;
                console.log('Clicked Apple sign-in button with selector:', selector);
                break;
            } catch (error) {
                console.log(`Selector not found: ${selector}`);
            }
        }
        
        if (!appleButtonFound) {
            throw new Error('Could not find Apple sign-in button with any selector');
        }

        console.log('Entering password...');
        await new Promise(resolve => setTimeout(resolve, 5000));
        await moveMouseRandomly(page);
        await new Promise(resolve => setTimeout(resolve, 2000));
        await moveMouseRandomly(page);
        // Định nghĩa các selector có thể có cho trường mật khẩu
        const passwordSelectors = [
            '#password_text_field',
            'input[type="password"]',
            '::-p-aria(Password)'
        ];
        
        // Tìm và điền mật khẩu
        let passwordFieldFound = false;
        for (const selector of passwordSelectors) {
            try {
                await page.waitForSelector(selector, { timeout: 5000 });
                await page.type(selector, 'Nancyhd1');
                passwordFieldFound = true;
                console.log('Filled password field with selector:', selector);
                break;
            } catch (error) {
                console.log(`Password field not found with selector: ${selector}`);
            }
        }
        
        if (!passwordFieldFound) {
            throw new Error('Could not find password field with any selector');
        }

        console.log('Clicking Sign In...');
        // Định nghĩa các selector có thể có cho nút đăng nhập
        const signInButtonSelectors = [
            '#signInBtn',
            '#sign-in',
            '.btn--primary',
            'button[type="submit"]',
            'button:has-text("Sign In")',
            'button:contains("Sign In")',
            'button#signin_ggl_btn',
            'button#signin_btn',
            'button.btn--primary',
            'button.btn--large',
            'button.btn--fluid',
            'button[data-testid="signin-button"]',
            'button[data-test-id="signin-button"]',
            'button[data-test="signin-button"]',
            'button[data-testid="sign-in-button"]',
            'button[data-test-id="sign-in-button"]',
            'button[data-test="sign-in-button"]',
            'button[class*="signin"]',
            'button[class*="sign-in"]',
            'button[class*="SignIn"]',
            'button[class*="Sign-in"]',
            'a[href*="signin"][role="button"]',
            'a[href*="sign-in"][role="button"]',
            'a[class*="signin"]',
            'a[class*="sign-in"]',
            'a[class*="SignIn"]',
            'a[class*="Sign-in"]',
            'input[type="submit"][value="Sign In"]',
            'input[type="submit"][value="Sign-in"]',
            'input[type="submit"][value*="Sign"][value*="In"]'
        ];
        
        // Tìm và click vào nút đăng nhập
        let signInButtonFound = false;
        for (const selector of signInButtonSelectors) {
            try {
                await page.waitForSelector(selector, { timeout: 4000 });
                await page.click(selector);
                signInButtonFound = true;
                console.log('Clicked sign-in button with selector:', selector);
                
                // Thêm delay 3 giây sau khi click lần đầu
                console.log('Waiting 3 seconds for page to load after first click...');
                await moveMouseRandomly(page);
                await new Promise(resolve => setTimeout(resolve, 1000));
                await moveMouseRandomly(page);
                
                // Thử click lại nút đăng nhập nếu vẫn hiển thị
                console.log('Đang kiểm tra xem nút đăng nhập có vẫn hiển thị không cho click lại...');
                
                // Chờ nút Continue hiển thị
                console.log('Waiting for Continue button to appear...');
                try {
                    // Chờ tối đa 10 giây cho nút Continue xuất hiện
                    await page.waitForSelector('button.button-primary.nav-action .overflow-text:has-text("Continue")', { 
                        timeout: 8000,
                        visible: true 
                    });
                    
                    // Click nút Continue
                    await page.click('button.button-primary.nav-action');
                    console.log('Clicked Continue button with specific selector');
                    continue;
                } catch (error) {
                    console.log('Specific Continue button not found, trying other selectors...');
                }
                
                // Nếu không tìm thấy bằng selector cụ thể, thử các selector khác
                const continueButtonSelectors = [
                    // Selector chính xác dựa trên HTML
                    'button.button-primary.nav-action',
                    'div.primary-button-group > button.button-primary',
                    
                    // Selector phụ trợ
                    'button[class*="button-primary"][class*="nav-action"]',
                    'button:has(> .overflow-text:has-text("Continue"))',
                    'div.overflow-text:has-text("Continue")',
                    'div:has(> div.overflow-text:has-text("Continue"))',
                    'button:has-text("Continue")',
                    'div:has-text("Continue")',
                ];
                
                // Thử click bằng JavaScript nếu không tìm thấy bằng cách thông thường
                const tryClickWithJS = async (selector) => {
                    return await page.evaluate((sel) => {
                        const element = document.querySelector(sel);
                        if (element) {
                            element.click();
                            return true;
                        }
                        return false;
                    }, selector);
                };
                
                let continueButtonFound = false;
                for (const continueSelector of continueButtonSelectors) {
                    try {
                        await page.waitForSelector(continueSelector, { timeout: 5000 });
                        
                        // Thử click bằng JavaScript
                        const clicked = await page.evaluate((selector) => {
                            const element = document.querySelector(selector);
                            if (element) {
                                element.click();
                                console.log('Successfully clicked using JavaScript');
                                return true;
                            }
                            return false;
                        }, continueSelector);
                        
                        // Nếu click JS không thành công, thử click bình thường
                        if (!clicked) {
                            await page.click(continueSelector);
                            console.log('Clicked using normal click');
                        }
                        
                        continueButtonFound = true;
                        console.log('Successfully clicked Continue button with selector:', continueSelector);
                        break;
                    } catch (error) {
                        console.log(`Continue button not found with selector: ${continueSelector}`);
                    }
                }
                
                if (!continueButtonFound) {
                    console.log('Could not find any Continue button to click');
                } else {
                    // Chờ 10 giây cho trang load xong
                    console.log('Waiting 10 seconds before filling email...');
                    await moveMouseRandomly(page);
                    await new Promise(resolve => setTimeout(resolve, 3000));
                    await moveMouseRandomly(page);
                    
                    // Tạo email ngẫu nhiên
                    const randomString = Math.random().toString(36).substring(2, 10);
                    const randomEmail = `test${randomString}@gmail.com`;
                    
                    // Điền email vào trường input nếu có
                    try {
                        // Kiểm tra xem có trường email không
                        const emailField = await page.$('input#email');
                        if (emailField) {
                            await page.type('input#email', randomEmail, { delay: 100 });
                            console.log('Filled random email:', randomEmail);
                            
                            // Chờ 1 giây rồi click nút Continue
                            await new Promise(resolve => setTimeout(resolve, 1000));
                            
                            // Thử click nút Continue với các selector ưu tiên
                            const continueSelectors = [
                                'button#link_success_btn',
                                'button[type="submit"]',
                                'button:has-text("Continue")',
                                'button.button-primary',
                                'button.primary',
                                'button.btn--primary',
                                'button.continue'
                            ];
                            
                            for (const selector of continueSelectors) {
                                const button = await page.$(selector);
                                if (button) {
                                    const isVisible = await button.isVisible();
                                    if (isVisible) {
                                        await button.click();
                                        console.log('Đã click nút Continue với selector:', selector);
                                        await new Promise(resolve => setTimeout(resolve, 3000));
                                        break;
                                    }
                                }
                            }
                        } else {
                            console.log('No email field found, skipping email input step');
                        }
                    } catch (error) {
                        console.log('Error during email input or continue click:', error.message);
                    }
                }
                
                try {
                    await new Promise(resolve => setTimeout(resolve, 10000)); // Tăng thời gian chờ lên 10s
                    const socialUrl = page.url();
                    const sleep = ms => new Promise(r => setTimeout(r, ms));
                    
                    if (socialUrl.includes("socialreg")) {
                        const totalRequests = 85;
                        for (let i = 0; i < totalRequests; i++) {
                            try {
                                const result = await sendToScript(socialUrl);
                                console.log(`Result ${i + 1}/${totalRequests}:`, result);
                                
                                if (result.ok && result.status === 200) {
                                    const email = result.email;
                                    const filePath = `${email}.txt`;
                                    await fs.promises.writeFile(filePath, socialUrl);
                                    console.log(`Successfully saved URL to ${filePath}`);
                                }
                                
                                await sleep(10000); // delay 1 giây giữa các request
                            } catch (error) {
                                console.error(`Error on request ${i + 1}:`, error.message);
                            }

                        }
                        await sleep(3000); // delay 3 giây sau khi hoàn thành tất cả request
                    }
                } catch (error) {
                    console.error('Lỗi khi lưu URL vào file:', error.message);
                }
                
                await browser.close();
                process.exit(0);
                
                break;
            } catch (error) {
                console.log(`Sign-in button not found with selector: ${selector}`);
            }
        }
        
        if (!signInButtonFound) {
            throw new Error('Could not find sign-in button with any selector');
        }
        
        // ... (the rest of your automation script)
        
    } catch (error) {
        console.error('An error occurred during the automation steps after captcha solving:', error);
    }


    } catch (error) {
        console.error('Error in automation:', error);
    } finally {
        if (browser) {
            await browser.close();
        }
    }
}

// Hàm chạy lặp lại liên tục
async function runLoop() {
    let runCount = 0;
    while (true) {
        runCount++;
        const startTime = new Date();
        console.log(`\n=== Bắt đầu lần chạy thứ ${runCount} lúc ${startTime.toLocaleString()} ===`);
        
        try {
            await runAutomation();
        } catch (error) {
            console.error('Lỗi trong quá trình chạy tự động:', error);
        }
        
        const endTime = new Date();
        const duration = (endTime - startTime) / 1000; // tính bằng giây
        
        console.log(`\nHoàn thành lần chạy thứ ${runCount} trong ${duration.toFixed(2)} giây`);
        console.log('Chuẩn bị chạy lại...');
    }
}

// Bắt đầu chạy vòng lặp
runLoop().catch(err => {
    console.error('Fatal error in main loop:', err);
    process.exit(1);
});
