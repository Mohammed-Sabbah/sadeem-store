const ERROR_MESSAGE_TRANSLATIONS = new Map([
    ["A Hub already exists for this Region", "يوجد مركز توصيل مسجل لهذه المنطقة."],
    ["A cancellation reason is required", "يرجى إدخال سبب الإلغاء."],
    ["A cancelled Order cannot be picked up", "لا يمكن استلام طلب ملغى."],
    ["A cancelled Order remains pending in a delivery task", "لا يمكن إبقاء طلب ملغى ضمن مهام التوصيل المعلقة."],
    ["A cart item no longer exists. Please remove or reselect it.", "أحد منتجات السلة لم يعد متاحاً. احذفه أو اختر منتجاً آخر."],
    ["A failed retry Order is no longer eligible", "لم يعد الطلب الفاشل مؤهلاً لإعادة محاولة التوصيل."],
    ["A pending delivery task cannot contain completed Orders", "لا يمكن أن تتضمن مهمة توصيل معلقة طلبات مكتملة."],
    ["A required Store location was not found", "تعذر تحديد موقع أحد المتاجر المطلوب للتوصيل."],
    ["A restaurant delivery task must contain exactly one Restaurant Order", "يجب أن تحتوي مهمة توصيل المطعم على طلب مطعم واحد فقط."],
    ["A session is required for store earning reversal", "تعذر إتمام عكس أرباح المتجر. حاول مرة أخرى."],
    ["A session is required for wallet payment", "تعذر إتمام الدفع من المحفظة. حاول مرة أخرى."],
    ["A task location has no valid address", "عنوان موقع مهمة التوصيل غير مكتمل أو غير صالح."],
    ["A task must be assigned before it can be started", "يجب إسناد المهمة إلى سائق قبل بدء التوصيل."],
    ["A valid Driver ID is required", "يرجى اختيار سائق صالح."],
    ["A valid Palestinian mobile number (059/056) is required for Jawwal Pay", "يرجى إدخال رقم جوال فلسطيني صحيح يبدأ بـ 059 أو 056."],
    ["Account changed. Refresh your cart.", "تغير الحساب. حدّث السلة قبل المتابعة."],
    ["Account changed. Refresh your wishlist.", "تغير الحساب. حدّث قائمة الأمنيات قبل المتابعة."],
    ["Active driver not found", "السائق غير موجود أو غير نشط."],
    ["An Order cannot be cancelled after delivery work completed", "لا يمكن إلغاء الطلب بعد اكتمال التوصيل."],
    ["An Order cannot be cancelled while a related delivery task is in progress", "لا يمكن إلغاء الطلب أثناء تنفيذ مهمة توصيل مرتبطة به."],
    ["An OrderGroup cannot be cancelled while it is in a shared DeliveryTask", "لا يمكن إلغاء مجموعة الطلبات أثناء وجودها في مهمة توصيل مشتركة."],
    ["An OrderGroup cannot mix LOCAL_ONLY and external delivery orders", "لا يمكن جمع الطلبات ذات التوصيل المحلي والخارجي في مجموعة واحدة."],
    ["An OrderGroup has not met the WAIT_ALL arrival condition", "لم تصل جميع الطلبات إلى نقطة التجميع بعد."],
    ["An active delivery task already exists for one or more Orders", "توجد مهمة توصيل نشطة لطلب واحد أو أكثر."],
    ["An active or completed final delivery task already exists for this OrderGroup", "توجد مهمة توصيل نهائية نشطة أو مكتملة لمجموعة الطلبات هذه."],
    ["Approved withdrawal amount cannot exceed requested amount", "لا يمكن أن يتجاوز مبلغ السحب الموافق عليه المبلغ المطلوب."],
    ["At least one Order ID is required", "يرجى اختيار طلب واحد على الأقل."],
    ["Authenticated customer not found", "تعذر العثور على حساب العميل. سجّل الدخول مجدداً."],
    ["Authentication required", "يرجى تسجيل الدخول للمتابعة."],
    ["Can't create an empty order", "لا يمكن إنشاء طلب فارغ. أضف منتجات إلى السلة أولاً."],
    ["Cancelling an Order after delivery work has started is not supported by the existing Order cancellation rules", "لا يمكن إلغاء الطلب بعد بدء التوصيل."],
    ["Cannot mix restaurant and general store items in one order", "لا يمكن جمع منتجات المطاعم والمتاجر العامة في طلب واحد."],
    ["Cannot mix restaurant items with general store items in the same cart", "لا يمكن جمع منتجات المطاعم والمتاجر العامة في السلة نفسها."],
    ["Cant change status of this driver because he has an active task", "لا يمكن تغيير حالة السائق لوجود مهمة توصيل نشطة لديه."],
    ["Captured payment amount does not match current order total", "المبلغ المدفوع لا يطابق إجمالي الطلب الحالي. راجع الطلب قبل المتابعة."],
    ["Cart can only contain items from one restaurant at a time", "يمكن أن تحتوي السلة على منتجات مطعم واحد فقط."],
    ["Cart cannot contain more than 50 items", "لا يمكن أن تحتوي السلة على أكثر من 50 منتجاً."],
    ["Cart changed. Refresh and confirm your order again.", "تغيرت السلة. حدّثها وراجع الطلب ثم أكّده مجدداً."],
    ["Cart changed. Refresh and try again.", "تغيرت السلة. حدّثها ثم حاول مرة أخرى."],
    ["Cart item not found", "المنتج المطلوب غير موجود في السلة."],
    ["Cart price unavailable. Please review this item.", "تعذر تحديد سعر أحد منتجات السلة. راجع المنتج وحاول مرة أخرى."],
    ["Cart revision is required", "تعذر تحديث السلة. حدّثها ثم حاول مرة أخرى."],
    ["Collecting-final delivery plan must have exactly one Hub", "يجب تحديد مركز تجميع واحد لخطة التوصيل."],
    ["Commission percentage must be a number between 0 and 100", "يجب أن تكون نسبة العمولة بين 0 و100."],
    ["Delivery task not found", "مهمة التوصيل المطلوبة غير موجودة."],
    ["Deposit proof must be reviewed before approval", "يرجى مراجعة إثبات الإيداع قبل الموافقة عليه."],
    ["Driver item cancellation is allowed only for a collecting task in progress or a pending local delivery task", "يمكن للسائق إلغاء منتج فقط أثناء مهمة تجميع جارية أو مهمة توصيل محلي معلقة."],
    ["Duplicate Order IDs are not allowed", "تتضمن الطلبات المرسلة طلباً مكرراً. راجع الاختيارات."],
    ["Every Order ID must be a valid Mongo ID", "تعذر قراءة أحد الطلبات المحددة. حدّث الصفحة وحاول مجدداً."],
    ["Existing delivery platform commission does not match the stored fee", "تعذر إتمام تسوية رسوم التوصيل. راجع بيانات الطلب أو تواصل مع الدعم."],
    ["Existing task earning does not match the stored Order allocation", "تعذر مطابقة أرباح مهمة التوصيل مع الطلب. تواصل مع الدعم."],
    ["Failed Order leg changed before it could be reset", "تغيرت حالة مرحلة التوصيل قبل إعادة المحاولة. حدّث الصفحة وحاول مجدداً."],
    ["Failed Order outcome changed before it could be saved", "تغيرت نتيجة التوصيل قبل حفظها. حدّث الصفحة وحاول مجدداً."],
    ["Failed task has no eligible failed Orders", "لا تحتوي المهمة الفاشلة على طلبات مؤهلة لإعادة المحاولة."],
    ["Final delivery leg changed during WAIT_ALL release", "تغيرت مرحلة التوصيل النهائي قبل إتاحتها. حدّث الصفحة وحاول مجدداً."],
    ["Forbidden", "لا تملك صلاحية تنفيذ هذا الإجراء."],
    ["Hub not found", "مركز التوصيل المطلوب غير موجود."],
    ["Insufficient Stock", "الكمية المطلوبة غير متوفرة حالياً."],
    ["Insufficient Jawwal Pay balance", "رصيد محفظة جوال باي غير كافٍ لإتمام العملية."],
    ["Insufficient Stock or invalid variant", "الكمية غير متوفرة أو أن خيار المنتج لم يعد صالحاً."],
    ["Insufficient available stock", "المخزون المتاح لا يكفي للكمية المطلوبة."],
    ["Insufficient withdrawable balance", "الرصيد المتاح للسحب لا يكفي لإتمام العملية."],
    ["Invalid Hub ID", "معرّف مركز التوصيل غير صالح."],
    ["Invalid Order Items", "تعذر التحقق من منتجات الطلب. حدّث السلة وحاول مجدداً."],
    ["Invalid Payment Method", "طريقة الدفع المحددة غير مدعومة."],
    ["Invalid User Role", "نوع الحساب غير مخول لتنفيذ هذا الإجراء."],
    ["Invalid cart item", "بيانات أحد منتجات السلة غير صالحة. حدّث السلة وحاول مجدداً."],
    ["Invalid end date", "تاريخ النهاية غير صالح."],
    ["Invalid order status", "حالة الطلب المحددة غير صالحة."],
    ["Invalid pagination parameters", "بيانات تقسيم النتائج إلى صفحات غير صالحة."],
    ["Invalid payment account ID", "معرّف حساب الدفع غير صالح."],
    ["Invalid start date", "تاريخ البداية غير صالح."],
    ["Invalid store ID", "معرّف المتجر غير صالح."],
    ["Invalid transfer provider", "جهة التحويل المحددة غير مدعومة."],
    ["Invalid user ID", "معرّف المستخدم غير صالح."],
    ["Invalid verification code", "رمز التحقق غير صحيح أو منتهي الصلاحية."],
    ["Invalid wishlist item", "بيانات أحد المنتجات في قائمة الأمنيات غير صالحة."],
    ["Jawwal Pay confirmation failed", "تعذر إتمام الدفع عبر جوال باي. يرجى التأكد من توفر رصيد كافٍ في محفظتك والمحاولة مرة أخرى."],
    ["Jawwal Pay paid outcome is invalid", "تعذر التحقق من نتيجة الدفع. تحقق من حالة العملية لدى جوال باي."],
    ["Jawwal Pay paid response is missing required verification fields", "تعذر التحقق من الدفع لعدم اكتمال بيانات العملية لدى جوال باي."],
    ["Jawwal Pay payment is not confirmed paid", "لم يؤكد جوال باي إتمام الدفع بعد."],
    ["Jawwal Pay payment not found", "عملية الدفع المطلوبة غير موجودة."],
    ["Jawwal Pay payment reference does not match the payment attempt", "بيانات عملية الدفع لا تطابق محاولة الدفع الحالية."],
    ["Jawwal Pay reservation could not be converted", "تعذر إتمام حجز المنتجات بعد تأكيد الدفع. تواصل مع الدعم."],
    ["Jawwal Pay reservation is required", "تعذر بدء الدفع لأن حجز المنتجات غير موجود. أعد المحاولة."],
    ["Jawwal Pay returned an invalid payment response", "تعذر التحقق من رد خدمة جوال باي. حاول مرة أخرى لاحقاً."],
    ["Jawwal Pay returned an unsupported payment status", "أعادت خدمة جوال باي حالة دفع غير معروفة. تحقق من حالة العملية لاحقاً."],
    ["Legacy delivery task is incompatible with the current task module", "تعذر معالجة مهمة التوصيل الحالية. تواصل مع الدعم."],
    ["Local Order delivery plan snapshot is invalid", "بيانات خطة التوصيل المحلي غير صالحة. تواصل مع الدعم."],
    ["Local delivery Order must be picked up before completion", "يجب تأكيد استلام الطلب من المتجر قبل إكمال التوصيل."],
    ["Mixed Order delivery plan final Hub is invalid", "مركز التوصيل النهائي في خطة الطلب غير صالح. تواصل مع الدعم."],
    ["Mixed Order delivery plan route snapshot is invalid", "مسار التوصيل المحفوظ للطلب غير صالح. تواصل مع الدعم."],
    ["Mixed Order delivery plan snapshot is invalid", "بيانات خطة توصيل الطلب غير صالحة. تواصل مع الدعم."],
    ["Mixed Order final delivery leg snapshot is invalid", "بيانات مرحلة التوصيل النهائي غير صالحة. تواصل مع الدعم."],
    ["No Hub fields supplied for update", "أدخل بيانات مركز التوصيل المطلوب تحديثها."],
    ["No active Hub is available for external delivery", "لا يوجد مركز تجميع نشط متاح للتوصيل الخارجي حالياً."],
    ["No verification code is configured for this task or OrderGroup", "رمز التحقق غير متاح لهذه المهمة. تواصل مع الإدارة."],
    ["One or more Orders were not found", "تعذر العثور على طلب واحد أو أكثر. حدّث الصفحة وحاول مجدداً."],
    ["One or more pending task Orders were not found", "تعذر العثور على طلبات معلقة في مهمة التوصيل. حدّث الصفحة وحاول مجدداً."],
    ["One or more stores are invalid or inactive", "أحد المتاجر غير متاح حالياً. حدّث السلة أو اختر منتجات من متجر آخر."],
    ["One or more task Orders were not found", "تعذر العثور على طلب واحد أو أكثر في مهمة التوصيل."],
    ["Only a failed task can be retried", "يمكن إعادة المحاولة للمهام الفاشلة فقط."],
    ["Only a pending or in-progress task without completed items can be cancelled", "لا يمكن إلغاء المهمة بعد اكتمال أي من طلباتها."],
    ["Only an assigned or pending-assigned task can be started", "يمكن بدء المهمة بعد إسنادها إلى سائق."],
    ["Only an in-progress task can be completed", "يمكن إكمال المهمة أثناء تنفيذها فقط."],
    ["Only an unstarted task can be assigned or reassigned", "لا يمكن إسناد المهمة أو تغيير سائقها بعد بدء التنفيذ."],
    ["Only restaurant stores can cancel an order through this route", "هذا الإجراء متاح لمتاجر المطاعم فقط."],
    ["Only restaurant stores can perform this order status transition", "تغيير حالة الطلب هذا متاح لمتاجر المطاعم فقط."],
    ["Order Group not found", "مجموعة الطلبات المطلوبة غير موجودة."],
    ["Order Item Not Found", "المنتج المطلوب غير موجود في الطلب."],
    ["Order Not Found", "الطلب المطلوب غير موجود."],
    ["Order already has a terminal task outcome", "تم تسجيل نتيجة نهائية لهذا الطلب في مهمة التوصيل."],
    ["Order cancellation is not valid for this delivery task", "لا يمكن إلغاء الطلب من خلال مهمة التوصيل هذه."],
    ["Order contains an invalid customer delivery address", "عنوان توصيل العميل في الطلب غير صالح. حدّث العنوان وحاول مجدداً."],
    ["Order delivery leg does not match the task route", "مرحلة توصيل الطلب لا تطابق مسار المهمة."],
    ["Order delivery leg is no longer in the expected state", "تغيرت حالة مرحلة التوصيل. حدّث الصفحة وحاول مجدداً."],
    ["Order delivery leg is not LOCAL_DELIVERY", "هذه المهمة ليست مرحلة توصيل محلي."],
    ["Order delivery leg is not in the expected cancellation state", "لا يمكن إلغاء الطلب في حالة التوصيل الحالية."],
    ["Order delivery leg is not ready after its prerequisite", "لم تصبح مرحلة التوصيل التالية جاهزة بعد."],
    ["Order delivery leg prerequisites are not complete", "أكمل مرحلة التوصيل السابقة قبل المتابعة."],
    ["Order delivery plan contains an invalid Hub transfer leg", "بيانات مرحلة النقل بين مراكز التوصيل غير صالحة."],
    ["Order delivery plan contains an invalid Store location", "تعذر تحديد موقع المتجر في خطة التوصيل."],
    ["Order delivery plan contains an invalid collection leg", "بيانات مرحلة تجميع الطلب غير صالحة."],
    ["Order delivery plan contains an invalid final delivery leg", "بيانات مرحلة التوصيل النهائي غير صالحة."],
    ["Order delivery plan contains an invalid leg type", "نوع مرحلة التوصيل غير صالح."],
    ["Order delivery plan contains an invalid local delivery leg", "بيانات مرحلة التوصيل المحلي غير صالحة."],
    ["Order delivery plan contains an invalid location", "يوجد موقع غير صالح في خطة التوصيل."],
    ["Order delivery plan contains an invalid location reference", "تعذر تحديد أحد المواقع في خطة التوصيل."],
    ["Order delivery plan contains an invalid restaurant direct leg", "بيانات توصيل المطعم المباشر غير صالحة."],
    ["Order delivery plan contains an unsupported leg type", "نوع مرحلة التوصيل غير مدعوم."],
    ["Order delivery plan is missing a required next leg", "خطة التوصيل لا تحتوي على المرحلة التالية المطلوبة."],
    ["Order delivery plan leg sequence is discontinuous", "ترتيب مراحل التوصيل غير مكتمل. تواصل مع الدعم."],
    ["Order delivery plan route snapshot is invalid", "بيانات مسار التوصيل المحفوظة غير صالحة."],
    ["Order delivery plan snapshot is invalid", "بيانات خطة التوصيل المحفوظة غير صالحة."],
    ["Order does not belong to the task store", "هذا الطلب لا يتبع المتجر المرتبط بمهمة التوصيل."],
    ["Order Group not found", "مجموعة الطلبات المطلوبة غير موجودة."],
    ["Order group not found", "مجموعة الطلبات المطلوبة غير موجودة."],
    ["Order has multiple READY delivery stages", "للطلب أكثر من مرحلة توصيل جاهزة. تواصل مع الدعم."],
    ["Order has no READY delivery stage", "لا توجد مرحلة توصيل جاهزة لهذا الطلب حالياً."],
    ["Order is not eligible for an unavailable-item cancellation", "لا يمكن إلغاء المنتج غير المتاح في حالة الطلب الحالية."],
    ["Order is not eligible for delivery task creation", "الطلب غير جاهز لإنشاء مهمة توصيل حالياً."],
    ["Order is not eligible for task completion", "الطلب غير جاهز لإكمال مهمة التوصيل."],
    ["Order is not in local delivery", "الطلب ليس ضمن مرحلة التوصيل المحلي."],
    ["Order is not included in this delivery task", "الطلب غير مشمول في مهمة التوصيل هذه."],
    ["Order is not pending in this delivery task", "الطلب ليس معلقاً ضمن مهمة التوصيل هذه."],
    ["Order items cannot be cancelled after delivery work has completed", "لا يمكن إلغاء منتجات الطلب بعد اكتمال التوصيل."],
    ["Order items cannot be cancelled after the driver confirms pickup", "لا يمكن إلغاء منتجات الطلب بعد تأكيد السائق استلامها."],
    ["Order items cannot be cancelled in the current delivery state", "لا يمكن إلغاء منتجات الطلب في حالة التوصيل الحالية."],
    ["Order items cannot be cancelled in the current local delivery state", "لا يمكن إلغاء منتجات الطلب في حالة التوصيل المحلي الحالية."],
    ["Order local delivery leg is not IN_PROGRESS", "مرحلة التوصيل المحلي ليست قيد التنفيذ."],
    ["Order local delivery leg is not in an eligible cancellation state", "لا يمكن إلغاء الطلب في حالة التوصيل المحلي الحالية."],
    ["Order not found", "الطلب المطلوب غير موجود."],
    ["Order not found while completing store earnings", "تعذر العثور على الطلب لإتمام تسوية أرباح المتجر."],
    ["Order outcomes are required for this task type", "يرجى إدخال نتيجة التوصيل لكل طلب في هذه المهمة."],
    ["Order payment has not been settled yet", "لم تتم تسوية دفع الطلب بعد."],
    ["Order pickup confirmation changed before it could be saved", "تغيرت حالة استلام الطلب قبل حفظ التأكيد. حدّث الصفحة وحاول مجدداً."],
    ["Order status changed before cancellation could complete", "تغيرت حالة الطلب قبل إتمام الإلغاء. حدّث الصفحة وحاول مجدداً."],
    ["Order status changed before collection completed", "تغيرت حالة الطلب قبل إتمام التجميع. حدّث الصفحة وحاول مجدداً."],
    ["Order status changed before item cancellation", "تغيرت حالة الطلب قبل إلغاء المنتج. حدّث الصفحة وحاول مجدداً."],
    ["Order status changed before its delivery task started", "تغيرت حالة الطلب قبل بدء مهمة التوصيل. حدّث الصفحة وحاول مجدداً."],
    ["Order status changed before its delivery task was cancelled", "تغيرت حالة الطلب قبل إلغاء مهمة التوصيل. حدّث الصفحة وحاول مجدداً."],
    ["Order task outcome changed before cancellation", "تغيرت نتيجة الطلب قبل إتمام الإلغاء. حدّث الصفحة وحاول مجدداً."],
    ["Order task outcome changed before completion", "تغيرت نتيجة الطلب قبل إتمام المهمة. حدّث الصفحة وحاول مجدداً."],
    ["OrderGroup cancellation is not allowed in the current delivery state", "لا يمكن إلغاء مجموعة الطلبات في حالة التوصيل الحالية."],
    ["OrderGroup is not available for delivery progression", "مجموعة الطلبات غير جاهزة للانتقال إلى مرحلة التوصيل التالية."],
    ["OrderGroup is not part of this final delivery task", "مجموعة الطلبات غير مشمولة في مهمة التوصيل النهائي هذه."],
    ["OrderGroup is not part of this local delivery task", "مجموعة الطلبات غير مشمولة في مهمة التوصيل المحلي هذه."],
    ["OrderGroup is not part of this restaurant delivery task", "مجموعة الطلبات غير مشمولة في مهمة توصيل المطعم هذه."],
    ["OrderGroup was not found", "مجموعة الطلبات المطلوبة غير موجودة."],
    ["A final delivery task must include every active Order in its OrderGroup", "يجب أن تشمل مهمة التوصيل النهائي جميع الطلبات النشطة في مجموعة الطلبات."],
    ["PLATFORM_COMMISSION_RATE must be a number between 0 and 100", "إعداد نسبة عمولة المتاجر العامة غير صالح. تواصل مع الدعم."],
    ["RESTAURANT_COMMISSION_RATE must be a number between 0 and 100", "إعداد نسبة عمولة المطاعم غير صالح. تواصل مع الدعم."],
    ["RESTAURANT_COMMISSION_RATE is required", "إعداد نسبة عمولة المطاعم مطلوب. تواصل مع الدعم."],
    ["PLATFORM_COMMISSION_PERCENTAGE must be a number between 0 and 100", "إعداد نسبة عمولة المنصة غير صالح. تواصل مع الدعم."],
    ["Payment account code already exists", "رمز حساب الدفع مستخدم بالفعل. اختر رمزاً آخر."],
    ["Payment account not found", "حساب الدفع المطلوب غير موجود."],
    ["Payment account payload must be an object", "بيانات حساب الدفع غير صالحة."],
    ["Payment confirmation is already in progress", "يجري التحقق من الدفع حالياً. انتظر قليلاً ثم حدّث الحالة."],
    ["Payment has already been fully refunded", "تم استرداد مبلغ الدفع بالكامل مسبقاً."],
    ["Payment has not been created by the provider", "لم تُنشأ عملية الدفع لدى مزود الخدمة بعد."],
    ["Payment is no longer active", "عملية الدفع هذه لم تعد نشطة."],
    ["Payment is not pending", "عملية الدفع ليست معلقة حالياً."],
    ["Payment not found", "عملية الدفع المطلوبة غير موجودة."],
    ["Payment status is unresolved. Reconcile before cancellation.", "تعذر التحقق من حالة الدفع. لا يمكن إلغاؤه الآن؛ حاول لاحقاً أو تواصل مع الدعم."],
    ["Payment status is unresolved. Reconcile before confirmation.", "تعذر التحقق من حالة الدفع. حدّث الحالة قبل التأكيد."],
    ["Payout amount exceeds the store's available balance", "مبلغ الدفعة أكبر من الرصيد المتاح للمتجر."],
    ["Payout amount must be greater than zero", "يجب أن يكون مبلغ الدفعة أكبر من صفر."],
    ["Pending deposit transaction not found", "طلب الإيداع المعلق غير موجود أو تمت معالجته مسبقاً."],
    ["Pending platform commission not found for zero store earning", "تعذر العثور على عمولة المنصة المرتبطة بالتسوية. تواصل مع الدعم."],
    ["Pending store earning has no saved commission percentage", "تعذر إتمام تسوية أرباح المتجر لغياب بيانات العمولة. تواصل مع الدعم."],
    ["Pending store earning not found", "أرباح المتجر المعلقة غير موجودة أو تمت معالجتها مسبقاً."],
    ["Pending transaction not found", "المعاملة المعلقة غير موجودة أو تمت معالجتها مسبقاً."],
    ["Pending withdrawal transaction not found", "طلب السحب المعلق غير موجود أو تمت معالجته مسبقاً."],
    ["Pickup can be confirmed only for an in-progress local delivery task", "يمكن تأكيد استلام الطلب أثناء تنفيذ مهمة توصيل محلي فقط."],
    ["Platform commission is not eligible for completion", "عمولة المنصة غير جاهزة للتسوية حالياً."],
    ["Platform commission not found for store earning", "تعذر العثور على عمولة المنصة المرتبطة بأرباح المتجر."],
    ["Platform commission not found for zero store earning", "تعذر العثور على عمولة المنصة المرتبطة بالتسوية."],
    ["Processed platform commission not found", "تعذر العثور على عمولة المنصة المسجلة."],
    ["Processed store earning not found", "تعذر العثور على أرباح المتجر المسجلة."],
    ["Processed store earning refund exceeds available balance", "قيمة استرداد أرباح المتجر أكبر من رصيده المتاح."],
    ["Product not found", "المنتج المطلوب غير موجود."],
    ["Product price has invalid monetary precision", "سعر المنتج غير صالح. حدّث المنتج وحاول مرة أخرى."],
    ["Provide at least one field to update", "أدخل حقلًا واحداً على الأقل لتحديثه."],
    ["Provider external reference does not match the payment attempt", "مرجع الدفع لا يطابق محاولة الدفع الحالية."],
    ["Provider payment amount does not match order total", "المبلغ المدفوع لا يطابق إجمالي الطلب."],
    ["Provider payment currency must be ILS", "عملة الدفع غير مطابقة للعملة المطلوبة."],
    ["Provider payment reference does not match the payment attempt", "مرجع الدفع لا يطابق محاولة الدفع الحالية."],
    ["Purchase has already been fully refunded", "تم استرداد قيمة الشراء بالكامل مسبقاً."],
    ["Purchased variant no longer exists; stock cannot be restored", "تعذر إعادة المنتج إلى المخزون لأنه لم يعد موجوداً."],
    ["RESTAURANT_RATE_PER_KM is invalid", "تعذر حساب أجرة التوصيل حالياً. حاول مرة أخرى لاحقاً."],
    ["Refund amount exceeds remaining allocations", "مبلغ الاسترداد يتجاوز المبلغ المتبقي القابل للاسترداد."],
    ["Refund amount exceeds the remaining payment amount", "مبلغ الاسترداد يتجاوز المبلغ المتبقي من عملية الدفع."],
    ["Refund amount exceeds the remaining purchase amount", "مبلغ الاسترداد يتجاوز المبلغ المتبقي من عملية الشراء."],
    ["Refunded eligible amount exceeds the remaining store earnings", "مبلغ الاسترداد يتجاوز أرباح المتجر المتبقية."],
    ["Restaurant Order has no READY direct delivery leg", "لا توجد مرحلة توصيل مباشر جاهزة لطلب المطعم."],
    ["Restaurant Order is not READY and eligible for delivery", "طلب المطعم غير جاهز للتوصيل حالياً."],
    ["Restaurant direct delivery plan snapshot is invalid", "بيانات خطة توصيل المطعم غير صالحة. تواصل مع الدعم."],
    ["Restaurant order items cannot be cancelled after preparation has started", "لا يمكن إلغاء منتجات المطعم بعد بدء التحضير."],
    ["Restaurant orders must contain items from one restaurant only", "يجب أن يحتوي طلب المطعم على منتجات من مطعم واحد فقط."],
    ["Restaurant store was not found", "المطعم المطلوب غير موجود أو لم يعد متاحاً."],
    ["Delivery address is outside the restaurant's delivery range", "عنوان التوصيل خارج نطاق التوصيل لهذا المطعم. اختر عنواناً أقرب."],
    ["Start date must be before end date", "يجب أن يسبق تاريخ البداية تاريخ النهاية."],
    ["Store Not Found", "المتجر المطلوب غير موجود."],
    ["Store address does not match the delivery leg region", "عنوان المتجر لا يطابق منطقة مرحلة التوصيل."],
    ["Store authentication is required", "يرجى تسجيل الدخول بحساب المتجر للمتابعة."],
    ["Store earning amount is invalid", "بيانات أرباح المتجر غير صالحة. تواصل مع الدعم."],
    ["Store earning could not be marked as processed", "تعذر إتمام تسوية أرباح المتجر. حاول مرة أخرى."],
    ["Store earning is missing for a positive balance reversal", "تعذر مطابقة رصيد المتجر مع سجل الأرباح. تواصل مع الدعم."],
    ["Store earning is not eligible for completion", "أرباح المتجر غير جاهزة للتسوية حالياً."],
    ["Store not found", "المتجر المطلوب غير موجود."],
    ["Store owner could not be resolved", "تعذر تحديد مالك المتجر. تواصل مع الدعم."],
    ["Store pending balance is inconsistent", "تعذر التحقق من رصيد المتجر المعلق. تواصل مع الدعم."],
    ["Submit only the six-digit verificationCode and optional item outcomes", "أرسل رمز التحقق المكوّن من ستة أرقام ونتائج المنتجات الاختيارية فقط."],
    ["Submit the OrderGroup ID and optional item outcomes", "أرسل معرّف مجموعة الطلبات ونتائج المنتجات الاختيارية فقط."],
    ["Submit the OrderGroup ID and verificationCode", "أرسل معرّف مجموعة الطلبات ورمز التحقق فقط."],
    ["Task Hub location snapshot is invalid", "بيانات موقع مركز التوصيل في المهمة غير صالحة."],
    ["Task Store location snapshot is invalid", "بيانات موقع المتجر في المهمة غير صالحة."],
    ["Task assignment changed before it could be saved", "تغير إسناد المهمة قبل حفظه. حدّث الصفحة وحاول مجدداً."],
    ["Task contains an unsupported Order outcome", "نتيجة أحد الطلبات في المهمة غير مدعومة."],
    ["Task could not be cancelled", "تعذر إلغاء مهمة التوصيل. حدّث الصفحة وحاول مجدداً."],
    ["Task could not be closed after all Orders were processed", "تعذر إغلاق مهمة التوصيل بعد معالجة الطلبات. تواصل مع الدعم."],
    ["Task could not be completed after all Orders were processed", "تعذر إكمال مهمة التوصيل بعد معالجة الطلبات. تواصل مع الدعم."],
    ["Task could not be started", "تعذر بدء مهمة التوصيل. حدّث الصفحة وحاول مجدداً."],
    ["Task customer address does not match the Order", "عنوان العميل في المهمة لا يطابق عنوان الطلب."],
    ["Task delivery leg is not IN_PROGRESS", "مرحلة التوصيل ليست قيد التنفيذ."],
    ["Task delivery leg was not found in its Order", "مرحلة التوصيل المرتبطة بالطلب غير موجودة."],
    ["Task has no remaining Orders to complete", "لا توجد طلبات متبقية لإكمالها في هذه المهمة."],
    ["Task has no remaining Orders to start", "لا توجد طلبات متبقية لبدء توصيلها في هذه المهمة."],
    ["Task legs have incompatible origins or destinations for their delivery stage", "مواقع الانطلاق أو الوصول لا تتوافق مع مرحلة التوصيل المحددة."],
    ["The next delivery leg is not in a valid prerequisite state", "لم تكتمل متطلبات مرحلة التوصيل التالية بعد."],
    ["This status transition is only supported for restaurant orders", "تغيير الحالة هذا متاح لطلبات المطاعم فقط."],
    ["This transaction cannot be cancelled", "لا يمكن إلغاء هذه المعاملة."],
    ["Transaction Not Found", "المعاملة المطلوبة غير موجودة."],
    ["Transaction amount and allocations are immutable", "لا يمكن تعديل مبلغ المعاملة أو توزيعه بعد إنشائها."],
    ["Transaction not found", "المعاملة المطلوبة غير موجودة."],
    ["Type must be wallet or bank", "اختر محفظة أو حساباً بنكياً."],
    ["Unsupported cart action", "إجراء السلة غير مدعوم. حدّث الصفحة وحاول مجدداً."],
    ["Unsupported delivery task type", "نوع مهمة التوصيل غير مدعوم."],
    ["Unsupported restaurant order status transition", "لا يمكن تغيير حالة طلب المطعم بهذه الطريقة."],
    ["Unsupported wishlist action", "إجراء قائمة الأمنيات غير مدعوم. حدّث الصفحة وحاول مجدداً."],
    ["User not found", "المستخدم المطلوب غير موجود."],
    ["Verification code has already been used", "تم استخدام رمز التحقق مسبقاً. اطلب رمزاً جديداً."],
    ["Quantity must be a positive whole number", "يجب أن تكون الكمية عدداً صحيحاً موجباً."],
    ["Wallet not found", "المحفظة المطلوبة غير موجودة."],
    ["Wallet not found, frozen, or insufficient balance", "تعذر الدفع: المحفظة غير متاحة أو الرصيد غير كافٍ."],
    ["Wallet not found, inactive, or frozen", "المحفظة غير متاحة حالياً. تواصل مع الدعم."],
    ["Wishlist cannot contain more than 50 items", "لا يمكن أن تحتوي قائمة الأمنيات على أكثر من 50 منتجاً."],
    ["Wishlist changed. Refresh and try again.", "تغيرت قائمة الأمنيات. حدّثها ثم حاول مرة أخرى."],
    ["Wishlist revision is required", "تعذر تحديث قائمة الأمنيات. حدّثها ثم حاول مرة أخرى."],
    ["Withdrawal amount must be greater than zero", "يجب أن يكون مبلغ السحب أكبر من صفر."],
    ["You already have a pending deposit request", "لديك طلب شحن معلق قيد المراجعة حالياً. انتظر حتى تتم الموافقة عليه أو رفضه قبل إنشاء طلب جديد."],
    ["You already have a pending withdrawal request", "لديك طلب سحب معلق قيد المراجعة حالياً. انتظر حتى تتم الموافقة عليه أو رفضه قبل إنشاء طلب جديد."],
    ["You dont have enough balance", "رصيدك غير كافٍ لإتمام العملية."],
    ["Zero store earning could not be marked as processed", "تعذر إتمام تسوية أرباح المتجر. حاول مرة أخرى."],
    ["isActive filter must be a boolean", "قيمة تصفية حالة التفعيل غير صالحة."],
    ["Phone number already exists", "رقم الهاتف مسجل مسبقاً. سجّل الدخول أو استخدم رقماً آخر."],
    ["Store is not pending approval", "لم يعد المتجر بانتظار الموافقة أو تمت معالجة طلبه مسبقاً."],
    ["Store owner not found", "تعذر العثور على مالك المتجر."],
    ["Seller phone number must be verified before store approval", "يجب على صاحب المتجر التحقق من رقم هاتفه قبل الموافقة على المتجر."],
    ["A valid product category is required", "اختر تصنيفاً صالحاً للمنتج."],
    ["Approval update contains unsupported fields", "تحتوي بيانات الموافقة على حقول غير مدعومة."],
    ["Cancellation data contains unsupported fields", "تحتوي بيانات الإلغاء على حقول غير مدعومة."],
    ["Cancellation data must be an object", "بيانات الإلغاء غير صالحة."],
    ["Category contains unsupported fields", "تحتوي بيانات التصنيف على حقول غير مدعومة."],
    ["Category data must be an object", "بيانات التصنيف غير صالحة."],
    ["Center contains unsupported fields", "تحتوي بيانات المركز على حقول غير مدعومة."],
    ["Delivery address contains unsupported fields", "يحتوي عنوان التوصيل على حقول غير مدعومة."],
    ["Delivery coordinates contain unsupported fields", "تحتوي إحداثيات التوصيل على حقول غير مدعومة."],
    ["Driver creation contains unsupported fields", "تحتوي بيانات إنشاء السائق على حقول غير مدعومة."],
    ["Driver data must be an object", "بيانات السائق غير صالحة."],
    ["Duplicate payout account", "حساب الاستلام مكرر."],
    ["Duplicate variants are not allowed in an order", "لا يمكن إضافة الخيار نفسه أكثر من مرة إلى الطلب."],
    ["Each Order ID must be a valid Mongo ID", "أحد معرّفات الطلبات غير صالح."],
    ["Each approval update must have a valid variantId", "أحد معرّفات خيارات المنتج في طلب الموافقة غير صالح."],
    ["Each order item must be an object", "بيانات أحد منتجات الطلب غير صالحة."],
    ["Each orderId must be a valid Mongo ID", "أحد معرّفات الطلبات غير صالح."],
    ["Each outcome may contain only orderId, outcome, failureReason, and failureNote", "تحتوي نتيجة الطلب على حقول غير مسموح بها."],
    ["Each stage percentage must be a number between 0 and 100", "يجب أن تكون نسبة كل مرحلة بين 0 و100."],
    ["Each variant ID must be a valid Mongo id", "أحد معرّفات الخيارات غير صالح."],
    ["Each variant attribute must contain a name and key, and only optional type and values", "يجب أن تتضمن كل سمة اسماً ومفتاحاً، ويمكن إضافة النوع والقيم اختيارياً فقط."],
    ["Each variant must be an object", "بيانات أحد خيارات المنتج غير صالحة."],
    ["Each variant update must have a valid variantId", "أحد معرّفات خيارات المنتج المراد تحديثها غير صالح."],
    ["Earnings percentages must be an object", "يجب إدخال نسب الأرباح بصيغة صحيحة."],
    ["Expected stock must be a non-negative whole number and requires stock", "يجب إدخال المخزون المتوقع كعدد صحيح غير سالب مع تحديد المخزون."],
    ["Hub contains unsupported fields", "تحتوي بيانات مركز التوصيل على حقول غير مدعومة."],
    ["Hub data must be an object", "بيانات مركز التوصيل غير صالحة."],
    ["Name filter must be between 1 and 100 characters", "يجب أن يتراوح طول الاسم المستخدم للبحث بين حرف و100 حرف."],
    ["Notification query must be an object", "بيانات الاستعلام عن الإشعارات غير صالحة."],
    ["Notifications query contains unsupported fields", "يحتوي الاستعلام عن الإشعارات على حقول غير مدعومة."],
    ["OTP data must be an object", "بيانات رمز التحقق غير صالحة."],
    ["OTP payload contains unsupported fields", "تحتوي بيانات رمز التحقق على حقول غير مدعومة."],
    ["Opening time and closing time cannot be identical", "يجب أن يختلف وقت افتتاح المتجر عن وقت إغلاقه."],
    ["Order contains unsupported fields", "تحتوي بيانات الطلب على حقول غير مدعومة."],
    ["Order data must be an object", "بيانات الطلب غير صالحة."],
    ["Order item contains unsupported fields", "تحتوي بيانات المنتج في الطلب على حقول غير مدعومة."],
    ["Order status payload contains unsupported fields", "تحتوي بيانات تغيير حالة الطلب على حقول غير مدعومة."],
    ["Order status payload must be an object", "بيانات تغيير حالة الطلب غير صالحة."],
    ["Payout contains unsupported fields", "تحتوي بيانات الدفعة على حقول غير مدعومة."],
    ["Payout data must be an object", "بيانات الدفعة غير صالحة."],
    ["Profile data must be an object", "بيانات الملف الشخصي غير صالحة."],
    ["Profile update contains unsupported fields", "يحتوي تحديث الملف الشخصي على حقول غير مدعومة."],
    ["Provide at least one Hub field to update", "أدخل حقلًا واحداً على الأقل لتحديث مركز التوصيل."],
    ["Provide at least one category field to update", "أدخل حقلًا واحداً على الأقل لتحديث التصنيف."],
    ["Provide at least one product field to update", "أدخل حقلًا واحداً على الأقل لتحديث المنتج."],
    ["Provide at least one profile field to update", "أدخل حقلًا واحداً على الأقل لتحديث الملف الشخصي."],
    ["Provide at least one store field to update", "أدخل حقلًا واحداً على الأقل لتحديث المتجر."],
    ["Provide exactly the stages applicable to this delivery type", "أدخل مراحل التوصيل المطلوبة لهذا النوع فقط."],
    ["Provide no more than one uploaded image per variant", "يمكن رفع صورة واحدة كحد أقصى لكل خيار."],
    ["Provide only the center field", "يمكن تحديث مركز المنطقة فقط من خلال هذا الإجراء."],
    ["Provide only the isActive field", "يمكن تحديث حالة التفعيل فقط من خلال هذا الإجراء."],
    ["Provide price, compare-at price, stock, attributes, status, or an uploaded image to update", "أدخل بيانات السعر أو المخزون أو السمات أو الحالة أو ارفع صورة لتحديث الخيار."],
    ["Request payload must be an object", "بيانات الطلب غير صالحة."],
    ["Store address contains unsupported fields", "يحتوي عنوان المتجر على حقول غير مدعومة."],
    ["Store address coordinates contain unsupported fields", "تحتوي إحداثيات عنوان المتجر على حقول غير مدعومة."],
    ["Store category cannot be set for restaurant stores", "لا يمكن تعيين تصنيف لمتجر مطعم."],
    ["Store contains unsupported fields", "تحتوي بيانات المتجر على حقول غير مدعومة."],
    ["Store data must be an object", "بيانات المتجر غير صالحة."],
    ["String variant attribute values cannot be empty", "لا يمكن أن تكون قيمة سمة الخيار فارغة."],
    ["String variant attribute values must be at most 80 characters", "يجب ألا يتجاوز طول قيمة سمة الخيار 80 حرفاً."],
    ["Unsupported cart fields", "تحتوي بيانات السلة على حقول غير مدعومة."],
    ["Unsupported cart item fields", "تحتوي بيانات أحد منتجات السلة على حقول غير مدعومة."],
    ["Unsupported delivery task filter", "نوع التصفية لمهام التوصيل غير مدعوم."],
    ["Unsupported wishlist fields", "تحتوي بيانات قائمة الأمنيات على حقول غير مدعومة."],
    ["Unsupported wishlist item fields", "تحتوي بيانات أحد المنتجات في قائمة الأمنيات على حقول غير مدعومة."],
    ["Variant approval status is invalid", "حالة الموافقة على الخيار غير صالحة."],
    ["Variant attribute keys must be non-empty and cannot contain dots or dollar signs", "يجب أن يكون مفتاح سمة الخيار غير فارغ وألا يحتوي على نقطة أو علامة دولار."],
    ["Variant attribute keys must be unique", "يجب ألا تتكرر مفاتيح سمات الخيار."],
    ["Variant attribute values must be strings, finite numbers, or booleans", "يجب أن تكون قيم سمات الخيار نصوصاً أو أرقاماً صالحة أو قيماً منطقية."],
    ["Variant attributes must be an array with at most 20 items", "يجب إدخال سمات الخيار كمصفوفة لا تتجاوز 20 سمة."],
    ["Variant attributes must be an object", "يجب إدخال سمات الخيار بصيغة كائن."],
    ["Variant attributes or their values are invalid", "سمات الخيار أو قيمها غير صالحة."],
    ["Variant contains unsupported fields", "تحتوي بيانات الخيار على حقول غير مدعومة."],
    ["Variant image must be a string of at most 2048 characters", "يجب أن يكون رابط صورة الخيار نصاً لا يتجاوز 2048 حرفاً."],
    ["Variant images must be uploaded through the server", "ارفع صور الخيارات من خلال نموذج الرفع المخصص."],
    ["Variant update contains unsupported fields", "يحتوي تحديث الخيار على حقول غير مدعومة."],
    ["Variants must be an array", "يجب إدخال خيارات المنتج على شكل قائمة."],
    ["Working hours are only supported for restaurant stores", "يمكن تحديد ساعات العمل لمتاجر المطاعم فقط."],
    ["cancellationReason is required", "يرجى إدخال سبب الإلغاء."],
    ["cancellationReason must be at most 500 characters", "يجب ألا يتجاوز سبب الإلغاء 500 حرف."],
    ["cursor must be a valid notification cursor", "مؤشر الإشعارات غير صالح. حدّث الصفحة وحاول مجدداً."],
    ["driverId must be a valid Mongo ID", "معرّف السائق غير صالح."],
    ["failureNote must be at most 300 characters", "يجب ألا تتجاوز ملاحظة تعذر التوصيل 300 حرف."],
    ["groupBy must be day, week, or month", "اختر تجميعاً حسب اليوم أو الأسبوع أو الشهر."],
    ["isActive must be true or false", "يجب أن تكون حالة التفعيل مفعلة أو غير مفعلة."],
    ["isDeleted must be a boolean", "قيمة حالة الحذف غير صالحة."],
    ["isTemporarilyPaused must be a boolean", "قيمة الإيقاف المؤقت غير صالحة."],
    ["items must be a non-empty array", "أضف منتجاً واحداً على الأقل."],
    ["limit must be between 1 and 100", "يجب أن يكون حد النتائج بين 1 و100."],
    ["orderGroupId must be a valid Mongo ID", "معرّف مجموعة الطلبات غير صالح."],
    ["orderIds must contain at least one Order ID", "اختر طلباً واحداً على الأقل."],
    ["page must be a positive integer", "يجب أن يكون رقم الصفحة عدداً صحيحاً موجباً."],
    ["startDate and endDate require period=custom", "يتطلب تحديد تاريخ البداية والنهاية اختيار فترة مخصصة."],
    ["verificationCode must contain exactly six digits", "يجب أن يتكون رمز التحقق من ستة أرقام."],

    ["A category can have at most 20 variant attributes", "يمكن أن يحتوي التصنيف على 20 سمة للخيارات كحد أقصى."],
    ["An order must contain between 1 and 50 items", "يجب أن يحتوي الطلب على منتج واحد على الأقل ولا يزيد على 50 منتجاً."],
    ["A variant can only be updated once per request", "لا يمكن تحديث الخيار نفسه أكثر من مرة في الطلب الواحد."],
    ["A variant must have an image or the product must have at least one image", "أضف صورة للخيار أو صورة واحدة على الأقل للمنتج."],
    ["A variant with these attributes already exists", "يوجد خيار بهذه السمات مسبقاً."],
    ["Add at least one variant before activating this product", "أضف خياراً واحداً على الأقل قبل تفعيل المنتج."],
    ["At least one product image is required", "أضف صورة واحدة على الأقل للمنتج."],
    ["At least one address is required", "أضف عنواناً واحداً على الأقل."],
    ["At least one variant is required", "أضف خياراً واحداً على الأقل."],
    ["Category cannot be deleted while assignments are in progress", "لا يمكن حذف التصنيف أثناء وجود عمليات مرتبطة قيد التنفيذ."],
    ["Category cannot be deleted while it has products", "لا يمكن حذف التصنيف قبل نقل المنتجات المرتبطة به أو حذفها."],
    ["Category cannot be set for restaurant products", "لا يمكن تعيين تصنيف لهذا المنتج لأنه تابع لمطعم."],
    ["Category cannot be updated while assignments are in progress or deletion is underway", "لا يمكن تحديث التصنيف أثناء وجود عمليات مرتبطة أو بدء حذفه."],
    ["Category could not be deleted because its state changed", "تغيرت حالة التصنيف قبل حذفه. حدّث الصفحة وحاول مجدداً."],
    ["Category not found", "التصنيف المطلوب غير موجود."],
    ["Category with this slug already exists", "يوجد تصنيف بهذا الاسم مسبقاً. اختر اسماً آخر."],
    ["City id already exists in this region", "يوجد معرّف لهذه المدينة مسبقاً في المنطقة."],
    ["Current password is incorrect", "كلمة المرور الحالية غير صحيحة."],
    ["Invalid credentials", "رقم الهاتف أو كلمة المرور غير صحيحة."],
    ["Invalid or expired OTP", "رمز التحقق غير صحيح أو انتهت صلاحيته. اطلب رمزاً جديداً."],
    ["Invalid or expired refresh token", "انتهت صلاحية جلسة الدخول. سجّل الدخول مجدداً."],
    ["Invalid or expired reset token", "رابط إعادة تعيين كلمة المرور غير صالح أو انتهت صلاحيته. اطلب رابطاً جديداً."],
    ["Invalid refresh token", "انتهت صلاحية جلسة الدخول. سجّل الدخول مجدداً."],
    ["No variant fields changed", "لم يتم تغيير أي بيانات للخيار."],
    ["Only approved stores can have their active status toggled", "يمكن تغيير حالة التفعيل للمتاجر الموافق عليها فقط."],
    ["Payout accounts changed. Reload before saving.", "تغيرت بيانات حسابات الاستلام. حدّث الصفحة قبل الحفظ."],
    ["Pending store not found", "طلب المتجر المعلق غير موجود أو تمت معالجته مسبقاً."],
    ["Product not found", "المنتج المطلوب غير موجود."],
    ["Refresh token reuse detected. Please log in again.", "انتهت صلاحية الجلسة. سجّل الدخول مجدداً للمتابعة."],
    ["Region not found", "المنطقة المطلوبة غير موجودة."],
    ["Region or city not found", "المنطقة أو المدينة المطلوبة غير موجودة."],
    ["Rejection reason is required", "يرجى إدخال سبب الرفض."],
    ["Select an active category", "اختر تصنيفاً نشطاً."],
    ["Store ID is required", "يرجى تحديد المتجر."],
    ["Store changed", "تغير المتجر المرتبط بالطلب. حدّث الصفحة وحاول مجدداً."],
    ["Store logo image is required", "يرجى اختيار صورة لشعار المتجر."],
    ["This product no longer has a valid category", "لم يعد تصنيف هذا المنتج صالحاً. اختر تصنيفاً نشطاً."],
    ["Transaction not found", "المعاملة المطلوبة غير موجودة."],
    ["User account is inactive", "الحساب غير نشط. تواصل مع الإدارة للمساعدة."],
    ["User is inactive or deleted", "الحساب غير نشط أو لم يعد موجوداً. سجّل الدخول مجدداً."],
    ["Variant attribute not found", "سمة الخيار المطلوبة غير موجودة."],
    ["Variant images must be uploaded as image files", "يجب رفع صور الخيارات كملفات صور."],
    ["Variant not found", "الخيار المطلوب غير موجود."],
    ["Variant stock cannot be lower than reserved stock", "لا يمكن أن تكون الكمية أقل من الكمية المحجوزة للطلبات."],
    ["Your wallet is not active", "محفظتك غير نشطة حالياً. تواصل مع الدعم."],
]);

const DYNAMIC_ERROR_TRANSLATIONS = [
    [/^An active Hub is required for region "(.+)"$/, "لا يوجد مركز توصيل نشط للمنطقة المحددة."],
    [/^Hub address does not match region "(.+)"$/, "عنوان مركز التوصيل لا يطابق المنطقة المحددة."],
    [/^One or more .+ do not have a valid region$/, "تعذر تحديد منطقة أحد المتاجر أو المستخدمين. حدّث العنوان وحاول مجدداً."],
    [/^One or more .+ belong to an invalid or inactive region$/, "منطقة أحد المتاجر أو المستخدمين غير صالحة أو غير نشطة."],
    [/^Unsupported payment account field: (.+)$/, "لا يمكن تعديل الحقل المحدد في حساب الدفع."],
];

function translateErrorMessage(message) {
    if (typeof message !== "string") {
        return null;
    }

    if (ERROR_MESSAGE_TRANSLATIONS.has(message)) {
        return ERROR_MESSAGE_TRANSLATIONS.get(message);
    }

    for (const [pattern, translation] of DYNAMIC_ERROR_TRANSLATIONS) {
        if (pattern.test(message)) {
            return message.replace(pattern, translation);
        }
    }

    const requiredField = message.match(/^(.+) is required$/);
    if (requiredField) {
        const label = VALIDATION_FIELD_LABELS[requiredField[1]] ||
            VALIDATION_FIELD_LABELS[requiredField[1][0].toLowerCase() + requiredField[1].slice(1)];
        return label ? `يرجى إدخال ${label}.` : null;
    }

    return null;
}

const VALIDATION_FIELD_LABELS = {
    accountHolder: "اسم صاحب الحساب",
    accountName: "اسم الحساب",
    accountNumber: "رقم الحساب",
    approvalStatus: "حالة الموافقة",
    address: "العنوان",
    addresses: "العناوين",
    analyticsPeriod: "الفترة الزمنية",
    amount: "المبلغ",
    attributes: "السمات",
    badge: "شارة الحساب",
    category: "التصنيف",
    categoryId: "التصنيف",
    city: "المدينة",
    cityId: "المدينة",
    code: "الرمز",
    compareAtPrice: "السعر قبل الخصم",
    coordinates: "إحداثيات الموقع",
    createdAt: "تاريخ الإنشاء",
    createdFrom: "تاريخ البداية",
    createdTo: "تاريخ النهاية",
    cursor: "مؤشر النتائج",
    deliveryAddress: "عنوان التوصيل",
    deliveryPhoneNumber: "رقم هاتف التوصيل",
    deliveryPhone: "رقم هاتف التوصيل",
    detailedAddress: "تفاصيل العنوان",
    detailedDeliveryAddress: "تفاصيل عنوان التوصيل",
    description: "الوصف",
    driverId: "السائق",
    email: "البريد الإلكتروني",
    endDate: "تاريخ النهاية",
    failureNote: "ملاحظة تعذر التوصيل",
    failureReason: "سبب تعذر التوصيل",
    field: "الحقل",
    groupBy: "طريقة التجميع",
    hubId: "مركز التوصيل",
    idempotencyKey: "مفتاح العملية",
    iban: "رقم الآيبان",
    id: "المعرّف",
    image: "الصورة",
    images: "الصور",
    isActive: "حالة التفعيل",
    isDefault: "العنوان الافتراضي",
    items: "المنتجات",
    latitude: "خط العرض",
    limit: "عدد النتائج",
    longitude: "خط الطول",
    max: "الحد الأعلى",
    min: "الحد الأدنى",
    mobile: "رقم الجوال",
    name: "الاسم",
    newPassword: "كلمة المرور الجديدة",
    notificationId: "الإشعار",
    offset: "بداية النتائج",
    orderId: "الطلب",
    orderIds: "الطلبات",
    orderNumber: "رقم الطلب",
    orderGroupId: "مجموعة الطلبات",
    outcome: "نتيجة التوصيل",
    page: "رقم الصفحة",
    password: "كلمة المرور",
    paymentId: "عملية الدفع",
    paymentReference: "مرجع الدفع",
    paymentMethod: "طريقة الدفع",
    phoneNumber: "رقم الهاتف",
    price: "السعر",
    productId: "المنتج",
    provider: "جهة التحويل",
    payoutAmount: "مبلغ الدفعة",
    payoutDetails: "تفاصيل الدفعة",
    payoutReference: "مرجع الدفعة",
    quantity: "الكمية",
    recipientName: "اسم المستلم",
    region: "المنطقة",
    regionId: "المنطقة",
    resetToken: "رمز إعادة تعيين كلمة المرور",
    rejectReason: "سبب الرفض",
    rejectionReason: "سبب الرفض",
    revision: "رقم تحديث البيانات",
    role: "نوع الحساب",
    search: "عبارة البحث",
    shortName: "الاسم المختصر",
    sku: "رمز المنتج",
    sortBy: "ترتيب النتائج",
    sort: "ترتيب النتائج",
    startDate: "تاريخ البداية",
    status: "الحالة",
    stock: "المخزون",
    storeId: "المتجر",
    storeName: "اسم المتجر",
    subtotal: "المجموع الفرعي",
    title: "العنوان",
    transferProof: "إثبات التحويل",
    transferProofImage: "صورة إثبات التحويل",
    token: "رمز الجلسة",
    transferDestination: "وجهة التحويل",
    transferProvider: "جهة التحويل",
    type: "النوع",
    userId: "المستخدم",
    variantId: "خيار المنتج",
    variantIds: "خيارات المنتج",
    verificationCode: "رمز التحقق",
    walletId: "المحفظة",
};

const VALIDATION_CONDITIONS = new Map([
    ["a boolean", "قيمة صحيحة أو خاطئة"],
    ["a date", "تاريخاً صالحاً"],
    ["a non-negative integer", "عدداً صحيحاً غير سالب"],
    ["a non-negative number", "رقماً غير سالب"],
    ["a non-negative whole number", "عدداً صحيحاً غير سالب"],
    ["a non-empty array", "قائمة تحتوي على عنصر واحد على الأقل"],
    ["a number", "رقماً صالحاً"],
    ["a positive integer", "عدداً صحيحاً موجباً"],
    ["a positive whole number", "عدداً صحيحاً موجباً"],
    ["a string", "نصاً"],
    ["an address object", "بيانات عنوان صالحة"],
    ["an object", "بيانات صالحة"],
    ["an array", "قائمة"],
]);

function getValidationFieldLabel(field) {
    if (typeof field !== "string" || field.length === 0) {
        return "البيانات المدخلة";
    }

    const segments = field.split(".");
    const lastSegment = segments[segments.length - 1].replace(/\[\d+\]/g, "");
    return VALIDATION_FIELD_LABELS[lastSegment] || "الحقل المحدد";
}

function translateValidationMessage(message, field) {
    if (typeof message !== "string") {
        return "تحقق من البيانات المدخلة.";
    }
    if (/[\u0600-\u06FF]/.test(message)) {
        return message;
    }

    const translated = translateErrorMessage(message);
    if (translated) {
        return translated;
    }

    const label = getValidationFieldLabel(field);
    let match = message.match(/^(.+?) is required$/i);
    if (match) {
        return `يرجى إدخال ${getValidationFieldLabel(field)}.`;
    }

    match = message.match(/^(.+?) must be a valid (?:Mongo )?ID$/i);
    if (match) {
        return `معرّف ${getValidationFieldLabel(field)} غير صالح.`;
    }

    match = message.match(/^(.+?) must be between (\d+) and (\d+) characters$/i);
    if (match) {
        return `يجب أن يتراوح طول ${label} بين ${match[2]} و${match[3]} حرفاً.`;
    }

    match = message.match(/^(.+?) must be between (-?\d+(?:\.\d+)?) and (-?\d+(?:\.\d+)?)(?:\s|$)/i);
    if (match) {
        return `يجب أن تكون قيمة ${label} بين ${match[2]} و${match[3]}.`;
    }

    match = message.match(/^(.+?) must (?:not exceed|be at most) (\d+) characters$/i);
    if (match) {
        return `يجب ألا يتجاوز طول ${label} ${match[2]} حرفاً.`;
    }

    match = message.match(/^(.+?) must be at most (\d+) characters$/i);
    if (match) {
        return `يجب ألا يتجاوز طول ${label} ${match[2]} حرفاً.`;
    }

    match = message.match(/^(.+?) must be an array (?:with|of) at most (\d+) (items|URLs?)$/i);
    if (match) {
        const unit = /url/i.test(match[3]) ? "رابطاً" : "عنصراً";
        return `يمكن أن تحتوي ${label} على ${match[2]} ${unit} كحد أقصى.`;
    }

    match = message.match(/^(.+?) must be (?:between|at least) (\d+) (?:and (\d+) )?(?:items|values|URLs|URLs?)$/i);
    if (match) {
        return match[3]
            ? `يجب أن يتراوح عدد ${label} بين ${match[2]} و${match[3]}.`
            : `يجب أن يحتوي ${label} على ${match[2]} عناصر على الأقل.`;
    }

    match = message.match(/^(.+?) must be at least (\d+) characters long$/i);
    if (match) {
        return `يجب ألا يقل طول ${label} عن ${match[2]} أحرف.`;
    }

    match = message.match(/^(.+?) must have at most (one|two|three|\d+) decimal places$/i);
    if (match) {
        const decimalPlaces = { one: "واحدة", two: "اثنتين", three: "ثلاث" }[match[2].toLowerCase()] || match[2];
        return `يجب ألا يتجاوز عدد المنازل العشرية في ${label} ${decimalPlaces}.`;
    }

    match = message.match(/^(.+?) must be greater than zero$/i);
    if (match) {
        return `يجب أن يكون ${label} أكبر من صفر.`;
    }

    match = message.match(/^(.+?) must be a valid (.+)$/i);
    if (match) {
        const validTypes = {
            "date": "تاريخاً صالحاً",
            "iso 8601 date": "تاريخاً صالحاً",
            "positive amount": "مبلغاً موجباً صالحاً",
            "url": "رابطاً صالحاً",
            "url or path": "رابطاً أو مساراً صالحاً",
            "palestinian mobile number (059 or 056)": "رقم جوال فلسطيني صالحاً يبدأ بـ 059 أو 056",
            "mongo id": "معرّفاً صالحاً",
        };
        if (validTypes[match[2].toLowerCase()]) {
            return `يجب أن يكون ${label} ${validTypes[match[2].toLowerCase()]}.`;
        }
    }

    match = message.match(/^(.+?) must contain between (\d+) and (\d+) (?:digits|characters)$/i);
    if (match) {
        const unit = /digits$/i.test(message) ? "أرقاماً" : "أحرف";
        return `يجب أن يحتوي ${label} على ${match[2]} إلى ${match[3]} ${unit}.`;
    }

    match = message.match(/^(.+?) must contain exactly (\d+) digits$/i);
    if (match) {
        return `يجب أن يتكون ${label} من ${match[2]} أرقام بالضبط.`;
    }

    match = message.match(/^(.+?) must contain at least one letter and one number$/i);
    if (match) {
        return `يجب أن تحتوي ${label} على حرف واحد ورقم واحد على الأقل.`;
    }

    match = message.match(/^(.+?) must contain only letters, numbers, underscores, or hyphens$/i);
    if (match) {
        return `يجب أن يحتوي ${label} على أحرف أو أرقام أو شرطة سفلية أو شرطة فقط.`;
    }

    match = message.match(/^At least one (.+) is required$/i);
    if (match) {
        return `يرجى إضافة ${label} واحد على الأقل.`;
    }

    match = message.match(/^(.+?) must be (?:on or after|on or before) (.+)$/i);
    if (match) {
        return `تاريخ ${label} غير متوافق مع التاريخ الآخر المحدد.`;
    }

    match = message.match(/^(.+?) must be one of: (.+)$/i);
    if (match) {
        return `القيمة المحددة لـ${label} غير مدعومة. اختر إحدى القيم المتاحة.`;
    }

    match = message.match(/^Unsupported (.+)$/i);
    if (match) {
        return `القيمة المحددة لـ${label} غير مدعومة.`;
    }

    match = message.match(/^(.+?) cannot be empty$/i);
    if (match) {
        return `لا يمكن أن يكون ${label} فارغاً.`;
    }

    match = message.match(/^(.+?) must be (.+)$/i);
    if (match && VALIDATION_CONDITIONS.has(match[2].toLowerCase())) {
        return `يجب أن يكون ${label} ${VALIDATION_CONDITIONS.get(match[2].toLowerCase())}.`;
    }

    match = message.match(/^(.+?) (?:is invalid|must be valid)$/i);
    if (match) {
        return `${label} غير صالح.`;
    }

    match = message.match(/^Invalid (.+)$/i);
    if (match) {
        return `${label} غير صالح.`;
    }

    return `تحقق من قيمة ${label} وحاول مرة أخرى.`;
}

module.exports = { translateErrorMessage, translateValidationMessage };
