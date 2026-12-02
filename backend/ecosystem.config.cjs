module.exports = {
  apps: [
    {
      name: 'eagleseye-backend',
      cwd: __dirname,
      script: './dist/server.js',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      autorestart: true,
      exp_backoff_restart_delay: 1000,
      kill_timeout: 10000,
      min_uptime: '10s',
      max_restarts: 50,
      time: true,
      env: {
        NODE_ENV: 'production',
        TZ: 'Asia/Kolkata',
      },
    },
  ],
};
