<template>
  <div
    class="absolute z-50 w-48 py-2 bg-white border rounded-md shadow-xl"
    :style="{ top: `${top}px`, left: `${left}px` }"
    @click.stop
  >
    <ul class="text-sm text-gray-700">
      <li>
        <a
          href="#"
          class="block px-4 py-2 hover:bg-gray-100"
          @click.prevent="$emit('action', 'properties')"
        >
          Properties
        </a>
      </li>
      <li>
        <a
          href="#"
          class="block px-4 py-2 hover:bg-gray-100"
          @click.prevent="$emit('action', 'duplicate')"
        >
          Duplicate
        </a>
      </li>
      <li>
        <a
          href="#"
          class="block px-4 py-2 hover:bg-gray-100"
          @click.prevent="$emit('action', 'removeWall')"
        >
          removeWall
        </a>
      </li>
      <li>
        <a
          href="#"
          class="block px-4 py-2 hover:bg-gray-100"
          @click.prevent="$emit('action', 'addWall')"
        >
          addWall
        </a>
      </li>
      <li>
        <a
          href="#"
          class="block px-4 py-2 hover:bg-gray-100"
          @click.prevent="$emit('action', 'top')"
        >
          Bring to Front
        </a>
      </li>
      <li>
        <a
          href="#"
          class="block px-4 py-2 hover:bg-gray-100"
          @click.prevent="$emit('action', 'bottom')"
        >
          Send to Back
        </a>
      </li>
      <li class="border-t my-1"></li>
      <li>
        <a
          href="#"
          class="block px-4 py-2 hover:bg-gray-100"
          @click.prevent="$emit('action', 'rotate')"
        >
          Rotate
        </a>
      </li>
      <li class="border-t my-1"></li>
      <li>
        <a
          href="#"
          class="block px-4 py-2 text-red-600 hover:bg-gray-100"
          @click.prevent="$emit('action', 'delete')"
        >
          Delete Room
        </a>
      </li>
    </ul>
  </div>
</template>

<script setup>
defineProps({
  top: {
    type: Number,
    required: true,
  },
  left: {
    type: Number,
    required: true,
  },
  roomId: {
    type: String,
    required: true,
  },
});

defineEmits(['action']);
</script>
