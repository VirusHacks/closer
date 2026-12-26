// Run this in Node.js or browser console to test user creation
const testUserCreation = async () => {
  const response = await fetch('/api/clerk-webhook', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'svix-id': 'test',
      'svix-timestamp': Date.now().toString(),
      'svix-signature': 'test'
    },
    body: JSON.stringify({
      type: 'user.created',
      data: {
        id: 'user_test123', // Your actual Clerk user ID
        email_addresses: [{ email_address: 'yourEmail@example.com' }],
        first_name: 'Your Name',
        image_url: 'https://example.com/avatar.jpg'
      }
    })
  })
  
  console.log('Response:', await response.text())
}

testUserCreation()