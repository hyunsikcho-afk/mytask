# 나의 업무 관리 (온라인)

GitHub Pages(화면)와 Supabase(로그인, 데이터)로 동작하는 개인 업무 관리 프로그램입니다.

## 처음 설치

### 1. Supabase
1. **New project**로 프로젝트를 만듭니다. 지역은 Northeast Asia (Seoul)를 고릅니다.
2. **SQL Editor**에 `schema.sql` 전체를 붙여넣고 **Run**을 누릅니다.
3. **Settings > API Keys**에서 Publishable key(`sb_publishable_…`)를, 프로젝트의 **Connect** 창에서 Project URL을 확인합니다.
4. `config.js`를 메모장으로 열어 두 값을 넣고 저장합니다. `sb_secret_…` 키는 절대 넣지 마세요.

### 2. GitHub
1. **New repository**로 Public 저장소를 만듭니다. 예: `mytask`
2. **Add file > Upload files**에 이 폴더의 파일을 모두 끌어다 놓고 **Commit changes**를 누릅니다.
3. **Settings > Pages**에서 Source는 *Deploy from a branch*, Branch는 *main / (root)*로 고르고 **Save**를 누릅니다.
4. 1~2분 뒤 `https://아이디.github.io/mytask/`로 접속됩니다.

### 3. 주소 등록과 첫 가입
1. Supabase **Authentication > URL Configuration**의 Site URL과 Redirect URLs에 위 주소를 넣습니다.
2. 접속해서 **Supabase 계정과 같은 이메일**로 바로 가입합니다. **가장 먼저 가입한 사람이 관리자**가 됩니다.
3. **설정과 데이터 > 데이터 가져오기**에서 PC 버전의 `data/tasks.db`를 고릅니다.

## 사용자 추가
- 새로 가입한 사람은 관리자가 **사용자 관리**에서 승인해야 쓸 수 있습니다. 업무는 각자 본인 것만 보입니다.
- Supabase 기본 메일은 프로젝트 팀 멤버에게만 발송됩니다. 다른 사람이 가입하려면 자체 메일(SMTP)을 연결하거나, Authentication의 Email 설정에서 **Confirm email**을 끕니다. 끄면 이메일 소유 확인이 없으니 승인하기 전에 본인인지 직접 확인하세요.
- 혼자 쓴다면 가입 후 Authentication 설정에서 새 사용자 가입을 꺼 두는 것이 안전합니다.

## 주의
- `tasks.db`, `config.json`, 백업 파일은 이 저장소에 올리지 마세요. 저장소는 누구나 볼 수 있습니다.
- 무료 프로젝트는 1주일가량 쓰지 않으면 일시 정지됩니다. Supabase 화면에서 다시 켤 수 있습니다.
- 무료 요금제는 DB 백업을 내려받을 수 없으니 **백업 파일 받기**를 주기적으로 눌러 두세요.
