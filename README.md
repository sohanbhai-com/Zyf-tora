# SOHAN GAME — Render
1. সব ফাইল একটি private GitHub রিপোতে আপলোড করুন (.dockerignore সহ)।
2. Render: New > Web Service > রিপো বাছুন। Language: Docker, Instance: Free।
3. Environment এ ADMIN_PASSWORD যোগ করুন। Health Check Path: /health.php
4. আলাদা কিছু লাগবে না: uptimerobot.php নিজেই প্রতি ৫ মিনিটে পিং করে।

সতর্কতা: Free প্ল্যানে restart/redeploy হলে গেম, ক্যাটাগরি ও আপলোড করা ছবি মুছে যায়।
পেইড প্ল্যানে ডেটা রাখতে: Disk যোগ করুন (Mount path /var/data) এবং DATA_DIR=/var/data দিন।
