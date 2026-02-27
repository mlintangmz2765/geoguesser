module.exports = {
    apps: [
        {
            name: "geoguesser-web",
            script: "node_modules/.bin/next",
            args: "start",
            cwd: "./",
            env: {
                NODE_ENV: "production",
                PORT: 3000
            }
        },
        {
            name: "geoguesser-socket",
            script: "socket/server.js",
            cwd: "./",
            env: {
                NODE_ENV: "production"
            }
        }
    ]
};
