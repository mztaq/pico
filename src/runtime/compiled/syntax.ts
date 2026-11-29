import { StreamLanguage } from '@codemirror/language';
const javaKeywords = /^(?:abstract|assert|break|case|catch|class|const|continue|default|do|else|enum|extends|final|finally|for|if|implements|import|instanceof|interface|native|new|package|private|protected|public|record|return|static|super|switch|synchronized|this|throw|throws|try|var|void|volatile|while|yield)$/;
const javaTypes = /^(?:boolean|byte|char|double|float|int|long|short|String|Integer|Double|Scanner)$/;
const vbKeywords = /^(?:AddHandler|And|AndAlso|As|ByRef|ByVal|Case|Class|Const|Continue|Dim|Do|Each|Else|ElseIf|End|Exit|For|Function|If|Imports|In|Inherits|Is|IsNot|Loop|Module|New|Next|Not|Of|Option|Or|OrElse|Private|Public|Return|Select|Shared|Step|Sub|Then|To|Try|Catch|Finally|Throw|Until|While|With|Xor)$/i;
const vbTypes = /^(?:Boolean|Byte|Char|Date|Decimal|Double|Integer|Long|Object|SByte|Short|Single|String|UInteger|ULong|UShort)$/i;
function compiledSyntax(vb: boolean) {
  return StreamLanguage.define({
    startState: () => ({ comment: false }),
    token(stream, state) {
      if (state.comment) {
        if (stream.skipTo('*/')) { stream.match('*/'); state.comment = false; } else stream.skipToEnd();
        return 'comment';
      }
      if (stream.eatSpace()) return null;
      if (vb ? stream.match(/^'/) || stream.match(/^REM\b/i) : stream.match('//')) { stream.skipToEnd(); return 'comment'; }
      if (!vb && stream.match('/*')) { state.comment = true; if (stream.skipTo('*/')) { stream.match('*/'); state.comment = false; } else stream.skipToEnd(); return 'comment'; }
      if (vb ? stream.match(/^"(?:[^"]|"")*"?/) : stream.match(/^(?:"(?:[^"\\]|\\.)*"?|'(?:[^'\\]|\\.)*'?)/)) return 'string';
      if (stream.match(/^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/)) return 'number';
      const word = stream.match(/^[A-Za-z_$][\w$]*/);
      if (word && typeof word !== 'boolean') {
        const name = word[0];
        if ((vb ? /^(?:True|False|Nothing)$/i : /^(?:true|false|null)$/).test(name)) return 'bool';
        if ((vb ? vbTypes : javaTypes).test(name)) return 'typeName';
        if ((vb ? vbKeywords : javaKeywords).test(name)) return 'keyword';
        return 'variableName';
      }
      if (stream.match(/^[+*/%&|^~!=<>?:-]+/)) return 'operator';
      stream.next();
      return 'punctuation';
    },
    languageData: { commentTokens: vb ? { line: "'" } : { line: '//', block: { open: '/*', close: '*/' } } },
  });
}
export const javaSyntax = compiledSyntax(false);
export const visualBasicSyntax = compiledSyntax(true);
