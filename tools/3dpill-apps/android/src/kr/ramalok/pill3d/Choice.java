package kr.ramalok.pill3d;

import android.content.DialogInterface;

/** 대화상자 버튼 동작을 MainActivity 로 넘겨요. (익명 클래스 대신 이름 있는 클래스를 써요) */
class Choice implements DialogInterface.OnClickListener {
    private final MainActivity act;
    private final int code;

    Choice(MainActivity a, int c) { act = a; code = c; }

    @Override
    public void onClick(DialogInterface d, int which) { act.onChoice(code); }
}
