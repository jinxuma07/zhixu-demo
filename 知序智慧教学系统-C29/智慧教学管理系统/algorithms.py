"""手写数据结构与算法，后端查询与排序的实际执行路径。"""
class HashTable:
    def __init__(self, capacity=97):
        self.buckets = [[] for _ in range(capacity)]
    def _hash(self, key):
        value = 0
        for char in str(key):
            value = (value * 31 + ord(char)) % len(self.buckets)
        return value
    def put(self, key, value):
        bucket = self.buckets[self._hash(key)]
        for pair in bucket:
            if pair[0] == key:
                pair[1] = value
                return
        bucket.append([key, value])
    def get(self, key):
        for k, value in self.buckets[self._hash(key)]:
            if k == key:
                return value
        return None

def merge_sort(items, key=lambda x: x, reverse=False):
    if len(items) < 2:
        return items[:]
    mid = len(items) // 2
    left = merge_sort(items[:mid], key, reverse)
    right = merge_sort(items[mid:], key, reverse)
    out, i, j = [], 0, 0
    while i < len(left) and j < len(right):
        before = key(left[i]) >= key(right[j]) if reverse else key(left[i]) <= key(right[j])
        if before:
            out.append(left[i]); i += 1
        else:
            out.append(right[j]); j += 1
    return out + left[i:] + right[j:]

def kmp(text, pattern):
    text, pattern = str(text).lower(), str(pattern).lower()
    if not pattern:
        return True
    lps = [0] * len(pattern)
    j = 0
    for i in range(1, len(pattern)):
        while j and pattern[i] != pattern[j]:
            j = lps[j - 1]
        if pattern[i] == pattern[j]:
            j += 1
        lps[i] = j
    j = 0
    for char in text:
        while j and char != pattern[j]:
            j = lps[j - 1]
        if char == pattern[j]:
            j += 1
            if j == len(pattern):
                return True
    return False

class LinkedQueue:
    class Node:
        def __init__(self, value):
            self.value, self.next = value, None
    def __init__(self):
        self.head = self.tail = None
    def enqueue(self, value):
        node = self.Node(value)
        if self.tail:
            self.tail.next = node
        else:
            self.head = node
        self.tail = node
    def dequeue(self):
        if not self.head:
            return None
        value = self.head.value
        self.head = self.head.next
        if not self.head:
            self.tail = None
        return value
