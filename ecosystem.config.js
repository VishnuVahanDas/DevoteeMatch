module.exports = {
  apps: [
    {
      name: "devoteematch",
      script: "npm",
      args: "start",
      env: {
        NODE_ENV: "production",
      }
    }
  ]
};
