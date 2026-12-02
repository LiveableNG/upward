Alias UpwardPay
Password: UpwardPay123@

Command to build: .\gradlew bundleRelease
chmod +x /home/blackfox17/projects/upward/client/apps/upward-pm/android/gradlew
cd android
./gradlew assembleRelease
./gradlew installRelease
./gradlew bundleRelease


sudo service redis-server start

cd server/apps/api
npx tsx prisma/seed-kitovu-market.ts
pnpm seed:estate-delivery-days