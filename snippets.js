// Code snippets for coding mode. Add your own: one string per snippet, lines joined with a newline.
// Rules: plain keyboard characters only, no blank lines, no tabs, indent with spaces, lines under 46 characters.
const code = (...lines) => lines.join("\n");

window.JUSTTYPE_SNIPPETS = {
  python: [
    code("def add(a, b):", "    return a + b", "print(add(2, 3))"),
    code("for i in range(5):", "    if i % 2 == 0:", "        print(i)"),
    code('names = ["ana", "ben", "cy"]', "for name in names:", '    print("hi " + name)'),
    code("count = 0", "while count < 3:", "    count += 1", "print(count)"),
    code("class Dog:", "    def __init__(self, name):", "        self.name = name"),
    code("squares = [x * x for x in range(6)]", "print(sum(squares))")
  ],
  java: [
    code("public class Main {", "    public static void main(String[] args) {", '        System.out.println("hello");', "    }", "}"),
    code("int sum = 0;", "for (int i = 1; i <= 5; i++) {", "    sum += i;", "}", "System.out.println(sum);"),
    code('String word = "java";', "if (word.length() > 3) {", '    System.out.println("long");', "}"),
    code("int[] nums = {4, 8, 15};", "for (int n : nums) {", "    System.out.println(n);", "}"),
    code("public int square(int x) {", "    return x * x;", "}"),
    code("ArrayList<String> list = new ArrayList<>();", 'list.add("one");', 'list.add("two");')
  ],
  c: [
    code("#include <stdio.h>", "int main() {", '    printf("hello");', "    return 0;", "}"),
    code("int total = 0;", "for (int i = 0; i < 4; i++) {", "    total += i;", "}", 'printf("%d", total);'),
    code("int max(int a, int b) {", "    if (a > b) return a;", "    return b;", "}"),
    code("int nums[3] = {1, 2, 3};", "for (int i = 0; i < 3; i++) {", '    printf("%d", nums[i]);', "}"),
    code("struct Point {", "    int x;", "    int y;", "};"),
    code('char name[] = "code";', "int len = 0;", "while (name[len] != 0) len++;")
  ],
  cpp: [
    code("#include <iostream>", "using namespace std;", "int main() {", '    cout << "hello";', "    return 0;", "}"),
    code("vector<int> v = {3, 1, 2};", "sort(v.begin(), v.end());", "for (int x : v) cout << x;"),
    code('string s = "cpp";', 's += " rocks";', "cout << s.size();"),
    code("class Cat {", "public:", "    string name;", "};"),
    code("int fact(int n) {", "    if (n <= 1) return 1;", "    return n * fact(n - 1);", "}"),
    code("map<string, int> ages;", 'ages["ana"] = 20;', 'cout << ages["ana"];')
  ],
  javascript: [
    code("const add = (a, b) => a + b;", "console.log(add(2, 3));"),
    code("const nums = [1, 2, 3, 4];", "const odd = nums.filter((n) => n % 2);", "console.log(odd);"),
    code("for (let i = 0; i < 3; i++) {", "    console.log(i);", "}"),
    code("function greet(name) {", '    return "hi " + name;', "}"),
    code('const user = { name: "ana", age: 20 };', "console.log(user.name);"),
    code("let total = 0;", "[5, 10, 15].forEach((n) => {", "    total += n;", "});")
  ]
};