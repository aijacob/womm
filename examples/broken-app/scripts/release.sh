#!/bin/bash
set -e
sed -i "s/0.0.0/$1/" package.json
grep -oP "version\": \"\K[^\"]+" package.json
