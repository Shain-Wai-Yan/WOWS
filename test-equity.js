const fs = require('fs');

async function check() {
    const res = await fetch('http://localhost:3000/api/paper-trading/sync', {
        headers: { 'Cookie': 'dummy' } // Need auth? Maybe we don't have auth in curl
    });
    console.log(res.status);
}
check();
