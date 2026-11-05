#!/usr/bin/env bash
# 이 저장소에서 커밋할 때 "ramalok3846 + Claude 공동 작성"이 되도록 git 설정을 맞춰요.  사용: bash scripts/setup-git.sh
set -e
cd "$(dirname "$0")/.."
git config user.name "ramalok3846"
git config user.email "happynuri486@naver.com"
git config commit.template .gitmessage
echo "작성자: $(git config user.name) <$(git config user.email)>"
echo "커밋 템플릿: .gitmessage (Co-authored-by: Claude 포함)"
